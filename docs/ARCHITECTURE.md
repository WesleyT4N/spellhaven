# Spellhaven architecture

How the game is put together, one section per system. Describes `main` at ea2901a (2026-12-19).

Keep this file current: when a PR changes the structure described here (a new folder or module, a new system, a changed data flow, draw order, build step or test), update the matching section in the same PR and move the commit and date above. [CLAUDE.md](../CLAUDE.md) spells out which change touches which doc. A readable, mostly diagram version for sharing is the Claude Doc [Spellhaven: Architecture](https://claude.ai/artifact/Rx8xwUH1ZccPYYdoNU7kRB); a change here updates it too.

It follows [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel)'s layout on purpose, so code and habits carry over.

- [Overview](#overview)
- [Assets](#assets)
- [Loop and screen](#loop-and-screen)
- [The World and the step](#the-world-and-the-step)
- [Events](#events)
- [The day loop](#the-day-loop)
- [Saves](#saves)
- [Areas](#areas)
- [The tide](#the-tide)
- [The forest, the bag and gathering](#the-forest-the-bag-and-gathering)
- [Drops](#drops)
- [Actors and the mage](#actors-and-the-mage)
- [Runes and the grimoire](#runes-and-the-grimoire)
- [Levels and the skill tree](#levels-and-the-skill-tree)
- [Villagers and talk](#villagers-and-talk)
- [The store, the alchemy bench and eating](#the-store-the-alchemy-bench-and-eating)
- [Moving the furniture](#moving-the-furniture)
- [The garden](#the-garden)
- [Wood cutting](#wood-cutting)
- [The mine](#the-mine)
- [Tower upgrades](#tower-upgrades)
- [Requests](#requests)
- [Spells and the effect pipeline](#spells-and-the-effect-pipeline)
- [Lasting states and reactions](#lasting-states-and-reactions)
  - [Spell effects](#spell-effects)
- [Monsters](#monsters)
- [The defense night](#the-defense-night)
- [The story and the first week](#the-story-and-the-first-week)
- [The quest tracker and the quest log](#the-quest-tracker-and-the-quest-log)
- [The script](#the-script)
- [Hit feel and the knockout](#hit-feel-and-the-knockout)
- [Content tables](#content-tables)
- [Input and controls](#input-and-controls)
- [Settings and the options menu](#settings-and-the-options-menu)
- [Scenes, overlays and HUD](#scenes-overlays-and-hud)
- [The HD stage](#the-hd-stage)
- [Ground shadows](#ground-shadows)
- [Ink outlines](#ink-outlines)
- [Sound](#sound)
- [Where each system plugs in](#where-each-system-plugs-in)
- [Verification tools](#verification-tools)
- [Asset lab](#asset-lab)
- [Playtest menus, snapshots and moments](#playtest-menus-snapshots-and-moments)
- [Build and publish](#build-and-publish)
- [Releases and the apps](#releases-and-the-apps)
- [Testing and CI](#testing-and-ci)
- [Not here yet](#not-here-yet)

## Overview

TypeScript and plain Canvas 2D, no engine, with the 3D stage the world is shown on drawn by [Three.js](https://threejs.org), built by Vite into one self-contained HTML file for the browser, and into a page with its asset files beside it for the Windows and Android apps. The game opens on a title screen, which starts the play scene with a new or a saved game. Everything that changes during play is one plain object, the `World`. One function, `stepWorld(world, intent)`, advances it a step and returns a list of events. The play scene turns input into that `Intent`, steps the World, turns the events into effects and sounds, and draws what it finds. Nothing in `src/game/` draws or touches the browser, so the tests and tools run it in Node.

```mermaid
flowchart LR
  shell["Shell: main.ts<br/>fixed 60 Hz step, one active Scene"] --> scene
  input["Keyboard and touch<br/>engine/input.ts"] -- "held keys, presses, taps,<br/>the held pointer" --> controls["scenes/controls.ts"]
  controls -- "Intent, UiInput" --> scene["PlayScene<br/>scenes/play.ts"]
  scene -- "stepWorld(world, intent)" --> rules
  rules -- "events" --> scene
  subgraph rules ["Rules (game/), no drawing, no DOM"]
    world["World and stepWorld<br/>world.ts"]
    readers["Shared readers<br/>here.ts, reach.ts"]
    systems["mage, runes, spells, effects, bag, drops, store,<br/>alchemy, furniture, upgrades, garden, timber, mine, monsters, hit feel, villagers, requests,<br/>one file per system"]
    areas["Areas<br/>area.ts, areas/"]
    data["Content tables<br/>data/"]
    words["The script's reader<br/>script.ts"]
    world -- "stepWorld calls each system" --> systems
    systems --> readers
    world --> readers
    systems --> areas
    systems --> data
    data --> words
  end
  scriptfile["script/script.json<br/>every line the player reads"] --> words
  scene -- "top overlay takes input" --> overlays["Overlay stack<br/>scenes/overlays/"]
  rules -. "read each frame" .-> draw["Drawing<br/>play.ts, groundView.ts, characterView.ts, hud.ts, day.ts, worldFx.ts, monsterView.ts,<br/>hitFeelView.ts, requestView.ts, towerView.ts, furnitureView.ts, gardenView.ts, timberView.ts, dropView.ts, iris.ts,<br/>particleFx.ts (spells and world effects as toon particles: particles.ts,<br/>spellRecipes.ts, spellBuilder.ts, worldRecipes.ts, propFx.ts), engine/gfx.ts"]
  draw -- "the world, every frame" --> stage["The HD stage<br/>scenes/hdView.ts, hdSheets.ts, hdModels.ts, shapes.ts,<br/>engine/diorama.ts, toonFx.ts (Three.js)"]
  models["assets/models/*.glb<br/>the models, glTF files"] -- "read at boot<br/>(engine/modelFile.ts)" --> stage
  title["TitleScene<br/>scenes/title.ts"] -- "new game, Continue,<br/>or Jump to (dev build)" --> scene
  snapshot["a snapshot the page's link or build names<br/>dev/snapshots.ts, dev build"] -- "in place of the title,<br/>a game that never saves" --> scene
  scene -- "each morning, and on leaving" --> saving["scenes/saving.ts<br/>game/save.ts + engine/storage.ts"]
  saving -- "the saved World" --> title
  assets["assets/<br/>through engine/assets.ts"] --> draw
  scene -- "events, each step" --> sound["Sound<br/>scenes/sound.ts, engine/audio.ts"]
  assets --> sound
  tools["Node tests, npm run sim,<br/>npm run drive, npm run week, npm run perf"] -. drive .-> rules
```

```mermaid
flowchart LR
  root["spellhaven/"] --> assets["assets/<br/>PNG, JSON, TTF, MP3 and the models' GLB files the game ships"]
  root --> artsrc["art-src/<br/>source art, not shipped"]
  root --> src["src/"]
  root --> other["tests/ · scripts/ · docs/"]
  root --> apps["electron/ · android/ · build/ · capacitor.config.json<br/>the Windows and Android apps"]
  root --> scriptdir["script/<br/>script.json, editor/ (the page and its backdrops)"]
  src --> game["game/<br/>the rules"]
  game --> gdata["data/<br/>content tables"]
  game --> gareas["areas/<br/>maps as data"]
  src --> scenes["scenes/<br/>screens, HUD, controls"]
  scenes --> overlays["overlays/<br/>menus"]
  src --> engine["engine/<br/>assets, drawing, the HD stage's renderer, input, audio"]
  src --> dev["dev/<br/>script language, text map, browser hook,<br/>script catalogue and sync, the editor's previews,<br/>the week bot, the playtest menus"]
  artsrc -. "scripts/tiles.py, scripts/tower.py, scripts/title.py,<br/>scripts/gardenart.py, scripts/treeart.py" .-> assets
  scr["scripts/hitfx.py, markart.py, lockart.py, tower.py, icons.py, gardenart.py, treeart.py, uiart.py"] -. "draw effect sheets, icons and the UI kit's frames" .-> assets
  syn["scripts/babble.py, whoosh.py, irissfx.py, clink.py, attacksfx.py"] -. "build the babble syllables, the dodge and Spray whooshes,<br/>the closing circle's whoop, the shell clink<br/>and the monsters' attack sounds" .-> assets
  artsrc -. "scripts/requestart.py, scripts/beachart.py,<br/>scripts/buildings.py, scripts/upgradeart.py, scripts/mineart.py,<br/>scripts/raidart.py" .-> assets
  artsrc -. "scripts/models.ts (npm run models):<br/>art-src/models/ to assets/models/*.glb" .-> assets
  assets -. "read by" .-> engine
  scenes --> game
  scenes --> engine
  dev --> game
  dev --> scenes
  dev -. "fills scenes/devSeam.ts at boot" .-> scenes
  scriptdir -. "read by" .-> game
  sync["scripts/scriptsync.ts"] -. "checks, pulls, pushes" .-> scriptdir
  shots["scripts/editorshots.ts"] -. "takes the backdrops from the dev build" .-> scriptdir
  scriptdir -. "the backdrops, read by dev/scriptPreview.ts" .-> dev
  assets -. "scripts/appicon.py, from the title logo" .-> apps
```

| Path | What lives there |
| --- | --- |
| `src/main.ts` | Boot, window fitting, the fixed-step loop |
| `src/assetUrls.ts` | Hands every file under `assets/` to the asset registry (browser only) |
| `src/flags.ts` | Build flags (`DEV_TOOLS`) |
| `src/must.ts` | `must(value, what)`: says a value the type checker cannot see is there, and throws naming `what` if it is not. The lint bans `!`, so this is how the code makes that claim. See [Strict types and the lint](#strict-types-and-the-lint) |
| `src/guards.ts` | Type guards for values that come in from outside the code (JSON, storage, the page): `isRecord`, `isList`, `isStrings`, `oneOf` (one of a `const` list), `keysOf` (an object's keys, typed as its keys) and `elementById` (a page element of a given kind). The lint bans `as`, so this is how the code proves a value's type |
| `src/game/world.ts` | The `World` type, `newWorld()` (a plain world) and `newGame()` (the one New game starts, with the story on), `stepWorld()` with the step order, interacting, and exits and the crossing that takes the mage through one (`stepExits`, `stepCrossing`, `CROSS_STEPS`) |
| `src/game/here.ts` | The readers every system uses to look at the World: the area the mage is in as it stands now (`areaHere`, and `areaIn` for any area, with the tower room's moved furniture laid over it and the beach's tide on its sand; `spellArea`, the same as spells see it, without the props that have burned away), an area's state (`stateIn`, `stateHere`), the actors in his area (`actorsHere`, `findActor`) |
| `src/game/reach.ts` | What the interact key reaches: `reachTarget` and `reachOf`, `REACH`, `REACH_RADIUS` and `REACH_AROUND` (see [Villagers and talk](#villagers-and-talk)); and `nearUse`, whether the mage stands by a prop with a given `use`, which the store, the bench and the order book check |
| `src/game/events.ts`, `intent.ts`, `clock.ts`, `rng.ts` | The event list, the `Intent`, the step rate and `gameMinutes` (game minutes since the first midnight), seeded random numbers |
| `src/game/calendar.ts` | The calendar, plain arithmetic with no imports: the hours of a day (`DAY_START`, `EVENING_START` and so on), the week (`dayOfWeek`, `weekOf`), which days bring a defense night (`isDefenseDay`, `daysToDefense`, `nightNumber`, `closesWeek`), the time of day (`phaseOf`) and how a time is written (`clockText`) |
| `src/game/time.ts`, `save.ts` | The clock, going to bed and the change of day; a World to save text and back |
| `src/game/actors.ts`, `mage.ts` | The shared actor shape with HP; the mage |
| `src/game/ground.ts` | Which tile pictures each tile of an area is drawn with (layers, plain-tile variety), the small details scattered on the ground, and which frame of the waves a shore tile shows |
| `src/game/area.ts`, `areas/` | The `Area` type, ground, the tools that lay roads and patches, collision and exits, and a prop's facings (`faces`, `faced`); `areas/town.ts`, `areas/hill.ts`, `areas/forest.ts`, `areas/beach.ts`, `areas/mountain.ts` (the mountainside north of town, with the mine's mouth and its lift) and `areas/tower.ts` (the square room inside the mage's tower, with its fireplace, windows and furniture, each piece of furniture with its four facings, all sized from `assets/props/facings.json`) are the maps as data and `areas/index.ts` lists every area; `areas/mine.ts` lays out a floor of the mine from a seed (`mineFloor`) and gives the floor as it stands (`mineHere`), from the room pieces in `areas/mineRooms.ts` |
| `src/game/runes.ts`, `spells.ts`, `effects.ts`, `fx.ts` | Rune presses, the combination, fizzles, the grimoire and unlocks; what a cast does; the one effect pipeline; effect-sheet frame maths |
| `src/game/useHint.ts` | What the interact key would do from where the mage stands (talk, pick, read, sleep, shop, brew, take, sow, harvest, lift a piece of furniture, or set down the one in the air), for the touch screen's big button to name |
| `src/game/progress.ts`, `bag.ts`, `gather.ts`, `hotbar.ts` | Gold, XP, unlocks and `grant()`, the level XP makes (`levelOf`, `levelFill`) and the skill points it gives (`skillPoints`); item stacks, what was gathered this trip, and the hotbar's slots; picking gathering spots (`ripe`, `ripeOn`, `stepGather`); the hotbar's rules (which item is in hand and what the action key does with it) |
| `src/game/skills.ts` | The skill tree: learning a skill with a point (`learn`, `learnBlock`), and what learned skills change, read by each system through `skillTimes`, `skillMore`, `skillSlots`, `manaCost` and `castTime`; see [Levels and the skill tree](#levels-and-the-skill-tree) |
| `src/game/drops.ts` | Drops: what is taken from the world is spilled as pieces that arc out, bounce and settle on the ground, then fly to the mage once he is near and go into the bag (`spill`, `stepDrops`, `dropsIn`, `canPull`, `restSpot`); see [Drops](#drops) |
| `src/game/flights.ts` | `dropFlights`: the shots and globs in the air are dropped whenever the mage is taken somewhere else (an exit, the morning, the night's call to the square, the script's `area`) |
| `src/game/monsters.ts`, `hitFeel.ts` | Monster behaviour: the state machine, globs and boulders, fliers (`flying`), menders, a boss's moves and calls; hit tiers, the hit pause, slow motion and the mage's knockout |
| `src/game/villagers.ts` | Villagers: their routes through the day, friendship, injury and death, and whether the story is leading one (`leading`) |
| `src/game/talk.ts` | What villagers say: the line a villager says when the interact key reaches them (`stepTalk`), and their remark when a spell leaves them Wet or Muddy (`stepRemarks`). Apart from `villagers.ts` because a line can come from the story or a request, and both read the villagers |
| `src/game/requests.ts` | Requests: which are open, taking one, counting what was asked for, paying out, and what a villager says about theirs |
| `src/game/tower.ts`, `store.ts`, `alchemy.ts`, `consume.ts`, `upgrades.ts` | `tower.ts` holds `world.tower` and `stepTower`, which carries out what a menu asked for; the store's trades; the bench's repair and brewing; eating, drinking and the quick slots; ordering tower upgrades from Isolde and building them overnight |
| `src/game/furniture.ts` | Moving the tower room's furniture with the floating spell: the layout laid over the room (read through `areaIn` in `here.ts`), the piece in the air (`floating`, `stepFurniture`, `carryIntent`, `letGo`), the room's grid and where a piece may stand (`settle`, `placeRefusal`), the `move` and `tidy` acts, and `roomFault` for a loaded save. See [Moving the furniture](#moving-the-furniture) |
| `src/game/garden.ts` | The herb garden: where a plot can be made (`canPlot`), earth and water spells on the ground, sowing, the morning's growth and harvesting (`stepGarden`) |
| `src/game/tide.ts`, `areas/sea.ts` | The beach's tide. `areas/sea.ts` holds the ground side, among the maps so `here.ts` may use it: each sand corner's height above the sea (`seaHeights`, shaped by `carve` and `hollow`), the sea's level by the clock (`tideLevel`), the corners it covers (`covered`, kept dry by Earth pillars, `damsOf`) and the area with them turned to water (`tideArea`). `tide.ts` steps it (`stepTide`): Earth walls set as sandbanks, banks that come down, walkers and drops moved up out of the sea; and `underTide` and `tideTurns` for Isolde's nets job. See [The tide](#the-tide) |
| `src/game/states.ts` | Lasting states a spell leaves on the mage, a monster, a villager or a prop that catches fire (Wet, Burning, Muddy, Baked), the reactions when another element lands on one (`landElement`, `landPropElement`), mud underfoot making a monster Muddy (`mire`, for a frost ward's moat), and their wearing off and Burning's ticks (`stepStates`). See [Lasting states and reactions](#lasting-states-and-reactions) |
| `src/game/lessons.ts` | Learning shapes in the world: the forest's rune stone, its brambles burned off by fire and then read for the Wall shape (`stepLessons`, `stoneReady`, `STONE`). Old Fen's Ring lesson is in `story.ts` (`storyTalk`) |
| `src/game/mine.ts` | The mine: `world.mine` (the floor he is on and its seed, the deepest floor and lift stop reached, whether the floor is cleared), coming onto a floor (`enterFloor`, `nextFloor`, `wayIn`), earth spells chipping and breaking rocks, and a floor being cleared (`stepMine`). See [The mine](#the-mine) |
| `src/game/timber.ts` | Wood cutting: which areas' trees can be cut (`TIMBER_AREAS`), the cuts a wind spell makes in a tree, felling it for wood, and the stump growing back (`stepTimber`, `felled`, `cutsIn`, `standsOn`, `cuttable`) |
| `src/game/defense.ts` | The defense night: making, placing and taking back defenses, the way monsters walk to the inn, the evening the villagers shelter, the raid's waves and its boss, and how the night is won and lost. This file is the step, which the scenes and dev tools import from (inside the rules only `world.ts` does; other systems import the part they read); the parts are in `src/game/defense/` |
| `src/game/defense/` | `state.ts` (the night's numbers, what is saved, and readers such as `nightAhead`, `bossActor` and `clockHeld`), `placing.ts` (making, placing and taking back a defense, a barrier rising), `field.ts` (the flow field to the inn and `marchOn`), `moat.ts` (earth on a frost ward's ground making a mud moat, `stepMoats`), `night.ts` (the bell, the waves, winning, losing and the morning after) |
| `src/game/script.ts` | Reads the script (`script/script.json`): `lines`, `line` and `maybe` hand out an entry's lines, `scriptIds` lists the entries, `fill` and `withTown` put words into a line's braces |
| `src/game/story.ts` | The story: the guided arrival on day 1, the beat each later day of the first week points at, the town's name, villagers leading the way, and what the screen marks |
| `src/game/data/` | Content tables: `runes`, `skills`, `spells`, `items`, `plants`, `crops`, `trees`, `mine` (the rocks and the depth bands), `monsters`, `villagers`, `requests`, `recipes`, `repairs`, `upgrades`, `wards`, `waves`, `story` |
| `src/scenes/` | `scene.ts` (the `Scene` interface), `title.ts` (the title screen), `play.ts` (the play scene and camera), `groundView.ts` (the picture kept of the area's ground, and which part of it the camera sees), `characterView.ts` (the mage's clips, drawn around his feet at the `scale` in `mage.json`, the villagers, and the one frame and health bar of anything without a sheet), `hud.ts`, `day.ts` (the sky's colour for the hour, which lights the HD stage, and the clock), `controls.ts` (keys and touch to `Intent`), `settings.ts` (the player's keys and volumes, kept in storage), `touch.ts` (where the touch buttons sit and which one a finger is on), `layout.ts` (where the HUD's bars sit and what a tap or click landed on), `shadows.ts` (the sun the HD stage throws its shadows by: its lean, reach and strength for the hour, and which areas are indoors), `worldFx.ts` (events to effects: the fizzle's puff, a mend, eating and drinking, the rune stone's brambles burning, a mine rock chipped or broken and a hole opening, as toon bursts; `drawFx` draws the effect sheets that are left), `particleFx.ts` (`ParticleFx`, every toon effect: starts each spell's particles from the events and the shots in flight, plays a world effect once (`burst`) or keeps a steady one going while the scene asks for it (`hold`), and draws them all on the HD stage), `particles.ts` (`Particles`, the particle sim every toon effect shares: emitters, anchors that ride the mage or a shot, colour ramps, how each particle looks at its age, held plays), `spellRecipes.ts` (every named spell's effect as emitters, and `CAST`, the rune circle and staff glow of any cast), `spellBuilder.ts` (`recipeFor`, the effect of any spell: a named spell's own recipe, or one built from its parts for a spell cast in another shape), `worldRecipes.ts` (the world's toon effects as emitters: `BURSTS`, played once, and `STEADY`, held), `propFx.ts` (which props burn, smoke or drip, by the sprite they show, and where on each), `defenseView.ts` (the defenses, their effects, and the night's panel with the gates the wave comes by and the boss's bar), `notes.ts` (pickup notes over the mage as what he caught goes into the bag), `remarks.ts` (a villager's remark over their head when a spell soaks or muddies them, typed out in their babble voice), `monsterView.ts` (monsters, a boss's clip for each move, warning rings, globs and boulders, the pip of the element a monster is weak to, the aim lock's ring), `devBoxes.ts` (the dev view of hitboxes, spell areas and reaches), `hitFeelView.ts` (screen kick, flashes, recoil, sparks, damage numbers with the weak and resisted marks, the chips so far on a mine rock, and the bursts of the raiders' and bosses' moves), `towerView.ts` (the bench's sprite, turned or not, `brewFx`, which holds the bubbles or glint over its cauldron, and the tower room's windows' sky for the hour), `furnitureView.ts` (the floating spell: the room's grid on the floor and the square a floating piece would take, how high the piece hangs, and its key hints), `gardenView.ts` (the garden's soil, with Tobin's plots, and its crops), `timberView.ts` (a tree being cut: its cut stills, its shake, its fall and its stump, and `pose`, the same for a tree's model on the HD stage), `dropView.ts` (the pieces of a drop on the HD stage: each one its item's icon at twice its size as a small card, hovering while it rests), `iris.ts` (the circle that closes on the mage as he walks out of an area and opens on him in the next: `irisRadius`, `irisFull`, `drawIris`, `IRIS_OPEN_STEPS`), `hdView.ts` (`HdView`, the go-between that puts the world on the HD stage: the atlases, the three effect sheets, models, lights and the look for the hour; `hdFor`, `nightOf`), `hdSheets.ts` (what keeps the effect sheets from being sent more than they must: `Patches`, the few rectangles of a sheet drawn on, and `Print`, a fingerprint of how it was drawn), `hdModels.ts` (the HD stage's models as the game reads them from their files: `modelFor`, which picks a prop's shape by its id, `modelOf` and `hingeOf`), `shapes.ts` (the shape each prop sprite takes on the HD stage, read from `assets/props/shapes.json`), `sound.ts` (events to sounds and music), `toasts.ts` (events to lines of text at the top of the screen, moved down under a boss's bar), `requestView.ts` (props a request has changed, the fallen tree, the marks over villagers and the board), `questView.ts` (the quest tracker under the clock: `currentQuest`, the one quest it follows, and `QuestTracker`, the moment a quest just done stays on show), `requestText.ts` (a request's reward in words, and `talkTag`, the line over the talk box while a villager talks about a request), `saving.ts` (the save slot), `devSeam.ts` (where the dev build's Jump to and Cheats menus plug into the title screen and the pause menu, and the Cheats menu's auto dash switch, which `controls.ts` reads; empty in the player build), `menus.ts` (which key opens and shuts which menu), `menu.ts` (what menus share: the wash, a column of buttons, list moves, closing on a tap outside, the close hint), `menuFeel.ts` (how a menu's highlight pops and dips), `ui.ts` (parchment drawing helpers, `uiFont`, the UI's font for a size, and the bigger touch text: `textScale`, `lineH`, `fitWrap`, `fitSize`), `storyView.ts` (the story's markers and the arrow at the screen's edge, and `objectiveText`, a goal and its how-to line in their keyboard or touch form) |
| `src/scenes/overlays/` | `overlay.ts` (the stack), `pause.ts` (the pause menu), `options.ts` (the options menu: volumes, the HD-2D switch and keys), `bag.ts` (the bag screen), `grimoire.ts` (a book of two pages: the spells found so far, and the skill tree), `talk.ts` (the talk box), `requests.ts` (the request board and the quest log), `store.ts` (the store's buy and sell screen), `bench.ts` (the alchemy bench's screen), `orders.ts` (Isolde's order book, for the tower upgrades), `sleep.ts` (the question at the bed: sleep, or rest until 6 PM on a defense day), `daySummary.ts` (the page between two days), `craft.ts` (the Craft tab of the bag screen), `wrap.ts` (word wrap for the menus), `card.ts` (a page of story over black), `nameTown.ts` (the naming screen), `weekSummary.ts` (the page at the end of a week), `cutscene.ts` (a look away from the mage at another spot of the area, with lines under it: the signs of a defense night) |
| `src/engine/` | `assets.ts` (the registry, the inked copies of sprites, the model files, read at boot: `loadModels`, `assetModel`, and `assetBytes`, a file's bytes, a data URL decoded without a fetch), `modelFile.ts` (the layout of a model file, a glTF binary: `writeModel` and `readModel`, pure), `ink.ts` (the outline itself, on plain pixels, pure, and `stripOutline`, which takes a drawn outline off), `gfx.ts` (screen size, sprite, sheet-cell and 9-slice drawing), `diorama.ts` (`Diorama`, the HD stage's renderer, built on Three.js, see [The HD stage](#the-hd-stage)), `toonFx.ts` (`ToonFx`, the toon effects' particles as small inked 3D shapes on the stage, see [Spell effects](#spell-effects)), `input.ts` (keys, the touch stick, taps), `audio.ts` (sound, music and ambience playback), `storage.ts` (text kept between visits) |
| `src/dev/` | Tools for checking the game: `script.ts` (the script language), `ascii.ts` (the world as text), `hook.ts` (`window.spellhaven` in the dev build), `scriptCatalogue.ts` (what every entry of the game's script is, `checkScript`, and `storySpeaker`, who says each story speech), `scriptSync.ts` (carrying the script to the script editor page and back, pure), `scriptPreview.ts` (the script editor page's pictures of the game, built into the page only), `bot.ts` (the week bot: a player made only of intents), `week.ts` (`playWeek`, the first week as the bot plays it, with the tower upgrades it orders, and its report), `jumps.ts` (the Jump to menu's starting points, made by playing the week with the bot), `snapshots.ts` (the snapshots a preview page can open in: `RECIPES`, each a jump point and a dev script run on it), `moments.ts` (moments: the game being played kept under a name, the list a page keeps, and the code a moment travels as, pure), `momentBox.ts` (the page's text box a moment's code is copied from and pasted into) and `devMenus.ts` (the dev build's Jump to and Cheats menus, and `openingWorld`, the snapshot a page opens in) |
| `src/dev/lab/` | The asset lab, dev build only: `catalogue.ts` (what it lists and how tweaks are written back, pure), `lab.ts` (the lab scene and its two side panels, and the Models tab's drawing of a model file), `playground.ts` (the test ground's setup, pure), `dom.ts` (panel elements), `index.ts` (opening, closing, `window.spellhavenLab`) |
| `script/` | `script.json`, every line of text the player reads, one entry per id; `editor/index.html`, the script editor page; `editor/backdrop-town.png` and `backdrop-tower.png`, the still pictures its previews stand on (editor resources, not game assets). See [The script](#the-script) |
| `assets/` | Art, UI kit, fonts, sounds and music as real files, and the HD stage's models as glTF files in `assets/models/`. Nothing is written into the code. Detail in [ASSETS.md](ASSETS.md) |
| `art-src/` | Source art that is processed into `assets/` and not shipped (the tileset previews, and `requests/`, the PixelLab images the cabbages, cat, fallen tree and Isolde's nets are built from, and `tower/`, the tower room's tiles, the PixelLab fireplace, fire and rug, the four views of the furniture in `tower/facing/` (the armchair, plant, tea table, bed, bookshelf and bench facing south, east, north and west, PixelLab objects drawn from a high three-quarter camera), and the eating clip's rows, and `defenses/`, the frost crystal and the root wall, and `beach/`, the PixelLab images of the beach's props and gathering spots and of the Shell Crab and its animations, and `garden/`, the young redcaps and Tobin's turnips, and `trees/`, the PixelLab shake and fall animations of the oak and the pine, and `buildings/`, the PixelLab map objects the buildings, the stall, the request board, the well, the barrel, the hay bale, the lamp post, the signpost, Wick's lantern, the hearth and the forge are cut from, and `signs/`, the PixelLab map object of the building signs' post and blank board, and `upgrades/`, the PixelLab images of the tower upgrades and the order book, and `marks/`, the PixelLab stills of the two "!" marks (a monster noticing, a villager's request), and `fonts/`, the Pixelify Sans variable font and its licence, which `scripts/uiart.py` cuts into the UI's two fonts, and `models/`, the source of the HD stage's models: `models.ts`, the code that shapes each model and fits it to its sprite, which `scripts/models.ts` runs to write `assets/models/`) |
| `scripts/` | `artifact.mjs` (packs a build as an artifact page), `squeezePng.ts` (the build's lossless PNG squeeze, a Vite plugin), `serve.ts` (serves a built page's folder over http on this machine, for `drive`, `perf` and the browser tests), `tiles.py` (builds the terrain atlases, their cut-out copies, the plain-tile strips, the shore sheet and its waves, the mine's rock-wall sheet, the paving stones and the ground details), `title.py` (trims the title logo from `art-src/title/`, closes its outline, and builds its shine and the sparkle sheets), `hitfx.py` (draws the warning rings, the boss's among them, and the glob's shadow), `babble.py` (builds the villagers' babble syllables from sine waves), `whoosh.py` (builds the dodge's and a Spray's whooshes from shaped noise), `irissfx.py` (builds `iris-close`, the falling whoop of the circle closing on the mage as he walks out of an area, from a sliding sine, its octave and a breath of noise), `clink.py` (builds the knock of a hit on the Shell Crab's shell from a click of noise and four ringing partials), `attacksfx.py` (builds the forest monsters' attack sounds), `mineart.py` (`npm run mineart`: cuts the mine's rocks and their cracked looks, the hole, the ladder, the lift and the mine's mouth, the Rubble Mite's and the Drip Slime's strips, and the Stone and Crystal icons, from the PixelLab images in `art-src/mine/`), `raidart.py` (`npm run raidart`: cuts the Dusk Moth's, the Bark Ram's, the Balm Toad's, the Briar Mother's and the Slag Golem's strips and stills from the PixelLab pictures in `art-src/raid/`, and draws the weak and resisted marks, the gate arrows, the boss's skull and the element pips into the UI kit), `lockart.py` (draws the aim lock's ring, touch button and key hint), `touchart.py` (draws the green use face of the big touch button, the clear-runes touch button and its key hint), `signs.py` (draws the building signs from `art-src/signs/blank.png`), `buildings.py` (cuts the buildings, the stall, the request board, the well, the barrel, the hay bale, the lamp post, the signpost, Wick's lantern, the hearth and the forge from the PixelLab map objects in `art-src/buildings/`: clears the paving slab each building stands on, trims, mends the smithy, fills the stall's inside, paints the flame out of the lit hearth and makes its cold look, empties the forge's firebox for its hot look and makes its banked look by recolouring the coals (the fires themselves are toon effects), makes the lantern's dark and lit looks by recolouring its candle and glass, and prints each sprite's size and wall centre and half width for the area files), `requestart.py` (builds the looks of the cabbages and copies the cat, the fallen tree and Isolde's nets (dry and tangled) from `art-src/requests/`, and draws five item icons and the requests menu button), `tower.py` (builds the square tower room's picture, its window at four times of day, the fireplace and the rug from `art-src/tower/`, each piece of furniture facing south, east, north and west, cut from `art-src/tower/facing/`, the rug and doormat turned, and `assets/props/facings.json` with their sizes, the unmended bench from the mended one in each of its four views, the mage's eating clip), `icons.py` (draws the store's item icons into the UI kit), `audio.py` (builds `assets/audio/` from generated source audio: sound effects, music loops and ambience loops), `appicon.py` (cuts the app icons and the Android splash pictures from the title logo), `sim.ts` (play the rules from a terminal), `drive.ts` (drive the built game in a headless browser), `perf.ts` (measure frame time, canvas calls, allocations and load time of the built game in a headless browser), `models.ts` (writes the HD stage's models from `art-src/models/` into glTF files in `assets/models/`, and reads them back in Node for tests), `gltf-validator.d.ts` (types for the glTF validator the model test runs), `labSave.ts` (the dev server's endpoint that writes a tweaked JSON asset to disk); `menubuttons.py` (builds the small menu buttons of the keyboard HUD), `carry.py` (cuts the mage's carry and levitate sprites from the PixelLab sources), `defenseart.py` (builds the defenses' sprites and their icons from `art-src/defenses/`), `upgradeart.py` (builds the tower upgrades' sprites and the order book from `art-src/upgrades/`, leaving out the stew pot's fire and the smoke over its chimney, which are toon effects), `storyart.py` (draws the story's marker and edge arrow), `markart.py` (builds the two "!" marks, the monster's notice sheet and the request note, from the PixelLab stills in `art-src/marks/`), `uiart.py` (draws the UI kit's frames, the wooden windows, insets, buttons and item slots, writes their entries in `kit.json`, and cuts the two Pixelify Sans fonts from `art-src/fonts/`), `beachart.py` (trims the beach's props and gathering spots from `art-src/beach/`, makes their picked looks, draws the seashell's icon, cuts the Shell Crab's strips and draws the stars that circle it while it is open), `gardenart.py` (draws the soil sheets of the garden plots and of Tobin's (a cell for each way a plot's neighbours join it) and the seed icons, and copies each seed's sown mound, the young redcaps and Tobin's turnips from `art-src/garden/`), `treeart.py` (builds each tree's cut, shake and fall sheets and its stump in `assets/props/trees/` from `art-src/trees/`, and draws the Wood icon), `scriptsync.ts` (checks and lists the script, and carries it to the script editor page and back), `editorshots.ts` (takes the script editor's backdrops from the dev build), `week.ts` (plays the first week with the bot and prints its report) |
| `electron/` | `main.cjs`, the Windows app's shell: one Electron window around the native build (`dist-native/`). See [Releases and the apps](#releases-and-the-apps) |
| `android/`, `capacitor.config.json` | The Android app: a Capacitor project that wraps the native build, with its launcher icons and splash pictures. See [Releases and the apps](#releases-and-the-apps) |
| `build/` | `icon.png`, the Windows app's icon, made by `scripts/appicon.py` (electron-builder's resources folder; not the output of any build) |
| `tests/` | Node tests for `src/game/` (the story and the script among them) and for the sound choices in `src/scenes/sound.ts`, the menu highlight's motion, the asset lab's catalogue, the touch buttons' layout, the ground shadows' light, the part of the ground picture a camera copies, the ink outline, the shape every prop sprite takes on the HD stage, the model files, the circle that closes on the mage between areas, the tower upgrades and their order screen, the quest tracker and the quest log, property tests, the import rules between folders, the whole first week played by the bot, the Jump to menu's points and the cheats, the snapshots and moments, and three browser tests (the dev build, the asset lab and the script editor page), run with tsx; `run.ts` is the runner `npm test` starts; `helpers/` holds code the tests share (`json.ts`, the typed JSON readers, `depth.ts`, how many random games the tests play, and `window.d.ts`, the dev hooks' types on `window`), which `run.ts` does not run |

Import rules: `src/game/` imports only from `src/game/`, `src/must.ts`, JSON under `assets/` and the JSON under `script/`. `src/must.ts` and `src/guards.ts` import nothing. `src/engine/` never imports from `game/` or `scenes/`; `engine/ink.ts` imports nothing and runs in Node; `engine/diorama.ts` imports only `three` and `engine/toonFx.ts`, which imports only `three`, and `engine/modelFile.ts` only `src/must.ts` and `src/guards.ts`. `scenes/shapes.ts` and `scenes/hdModels.ts` load in Node too: there `scripts/models.ts` reads the model files from disk (`loadBakedModels`), so `tests/shapes.ts` can check every model. `art-src/models/models.ts` is not part of the game: only `scripts/models.ts` and the tests import it. Scenes may import from both. Inside `src/game/`, only `save.ts` imports `world.ts` for more than its types: the readers every system needs are in `here.ts` and `reach.ts`, so the systems `stepWorld` calls never import it back. The defense night's step, `defense.ts`, is imported in the rules by `world.ts` alone: a system that reads the night imports the part of `defense/` it needs (mostly `state.ts`), since `defense.ts` reaches the villagers, the monsters and the clock through `night.ts`. The bottom of the rules, `bag.ts` (the item stacks), `here.ts`, `clock.ts` and `calendar.ts`, import only the maps and tables, so any system can use them without closing a loop. `tests/layers.ts` checks these rules from the import lines. `scenes/sound.ts` and `engine/audio.ts` load in Node, where nothing plays. `src/dev/script.ts`, `ascii.ts`, `scriptCatalogue.ts`, `scriptSync.ts`, `bot.ts`, `week.ts` and `jumps.ts` import only from `game/` (and each other), so they run in Node; `snapshots.ts` (which also uses `jumps.ts` and `script.ts`) and `moments.ts` import only from `game/`, `src/guards.ts`, `src/must.ts` and those dev files, and run in Node too. `momentBox.ts` imports nothing and touches only the page. `hook.ts` and `devMenus.ts` also import the engine and scenes. The title screen and the pause menu do not import the dev menus: they reach them only through `scenes/devSeam.ts`, which the dev build fills in at boot. `scriptPreview.ts` imports the engine, scenes and rules and runs only in the browser; nothing in the game imports it. `src/dev/lab/catalogue.ts` imports nothing and `playground.ts` only the rules, so they run in Node too; the rest of `src/dev/lab/` imports the engine and scenes.

## Assets

Art and audio are real files under `assets/`, read through one registry, `src/engine/assets.ts`. What each folder holds, where it came from and what is still a placeholder is in [ASSETS.md](ASSETS.md).

```mermaid
flowchart TD
  files["assets/**/*.png, *.ttf, *.mp3"] --> glob["src/assetUrls.ts<br/>Vite import.meta.glob ?url"]
  meta["assets/**/*.json<br/>mage.json, effects.json, kit.json"] --> glob
  glob --> reg["engine/assets.ts, the one registry<br/>assetUrl, assetData, assetImage,<br/>assetPaths, assetDataPaths"]
  reg --> boot["main.ts boot<br/>loadImages() + loadFont(),<br/>then inkImages(ink.json) sets the rule"]
  boot --> draw["drawing code reads images synchronously<br/>sprite and cell (inked copy, made on first draw if not ready),<br/>assetImage('ui/kit/panel.png') for the plain file"]
  meta -- "effects.json imported directly" --> fxts["game/fx.ts<br/>needs frame counts in Node too"]
  meta -- "sounds.json, music.json, ambience.json imported directly" --> snd["scenes/sound.ts"]
  reg -- "assetUrl('audio/sfx/hit.mp3')" --> audio["engine/audio.ts<br/>decodes as the page opens, plays from the first key press or touch"]
```

- `main.ts` waits for every PNG to decode and for the UI fonts (`loadUiFonts`) before the first scene, so drawing never waits on a load. It does not wait for the inked copies; see [Ink outlines](#ink-outlines).
- In Node nothing is registered: every lookup comes back empty and nothing draws. That is why `src/game/` must not need images. The one piece of asset data the rules need, `assets/fx/effects.json`, is imported as a module by `game/fx.ts` and not through the registry. The content tables in `src/game/data/` are TypeScript for the same reason.
- A missing image draws nothing (`sprite`, `cell` and `nineSlice` skip it). Only the HUD bar fills throw.
- `sprite` and `cell` draw a sprite's inked copy when it has one; `assetImage` is always the file as it is. See [Ink outlines](#ink-outlines).

## Loop and screen

`main.ts` steps the active scene 60 times a second (`STEP_HZ` in `game/clock.ts`) however fast the screen refreshes. It draws a frame only when something may have changed: at least one step ran since the last frame drawn, or the window changed shape (`stale`, which is also set before the first frame, since resizing a canvas wipes it), or, with the dev hook's clock stopped (`dev.manual`), something asked for a frame (`dev.redraw`, below). So a 120 Hz screen gets 60 drawn frames a second, and the frames in between are skipped. Just before drawing it hands the frame's time to `feelFrame` (`scenes/menuFeel.ts`), which is the only clock the menu highlight's motion reads (with the dev clock stopped, `feelStill` holds every highlight at rest); a skipped frame does not call it. Time owed after a pause is capped at 100 ms, so a tab that was in the background does not fast-forward. The time since the last frame goes through `paced(dt)` before it is added to `owed`: within 1.5 ms of a whole number of half steps (`STEP_MS / 2`), it counts as exactly that, so on a 60, 120 or 30 Hz screen every frame owes a whole, even number of steps. Taken as read, a frame that came a hair early would owe no step and not be drawn, and the next would take two. A step runs while `owed` is at least `STEP_MS` less 0.001 ms. In the dev build the dev hook can stop this clock and step the game itself (see [Verification tools](#verification-tools)); then a frame is drawn only when `dev.redraw` is set, and drawing clears it. Every call to the dev hook (`window.spellhaven`) or the lab hook (`window.spellhavenLab`) sets it except their plain reads (`watched` in `dev/hook.ts`), because a frame of the 3D stage takes about a third of a second in headless Chromium with no graphics card, and every call into the page waits for the frame in progress. The dev build can also run the game fast: for each step owed, `main.ts` takes `dev.speed` steps (1, 2, 4 or 8, set from the Cheats menu, see [Playtest menus](#playtest-menus-snapshots-and-moments)), calling `endStep()` after each, so a key press counts in the first of them only. The player build always takes one. With the Cheats menu's frame timer on (`dev.timing`), it also times each frame it draws, from its steps to the end of `draw()`, notes the wait since the frame drawn before and how many steps the frame took, and writes the numbers top centre over everything else. A second line under them says what went on during the longest wait between two drawn frames of that second (see [Playtest menus](#playtest-menus-snapshots-and-moments)).

```mermaid
flowchart LR
  raf["requestAnimationFrame"] --> owed["add elapsed time to owed<br/>(at most 100 ms, snapped by paced()<br/>to whole half steps)"]
  owed --> step["while a step is owed:<br/>scene.update(), endStep(),<br/>dev.speed times in the dev build"]
  step --> any{"a step ran, the window changed,<br/>or the dev hook stopped the clock?"}
  any -- "no" --> skip["draw nothing,<br/>wait for the next frame"]
  any -- "yes" --> feel["feelFrame(now)"]
  feel --> layer["scene.draw(layer)<br/>offscreen, game pixels"]
  layer --> blit["scale to the window<br/>no smoothing"]
  blit --> text["scene.drawText(screen)<br/>sharp at any zoom"]
```

The game draws in game pixels. The screen is always 384 tall (`H`) and 640 wide at 5:3, which is 20 by 12 tiles of 32px and the size the art and UI kit were made for. `setView` in `engine/gfx.ts` widens or narrows it with the window, between 4:3 and 21:9, so other shapes show more or less of the area sideways and there are no black bars. Sprites go to an offscreen layer that is scaled up without smoothing. Text is drawn afterwards straight onto the real canvas, in the same game-pixel coordinates, so it stays sharp.

## The World and the step

`src/game/world.ts`. The `World` is everything that changes during play, as plain data: numbers, strings, arrays and plain objects, with no classes, no `Infinity` and no references between parts. `JSON.stringify(world)` is therefore a complete save (see [Saves](#saves)), and a loaded copy plays on exactly as the original would. The property tests check this at random moments of random games.

| Part of the World | Holds today | Type lives in |
| --- | --- | --- |
| `version`, `step`, `rng` | Save version, steps played, the random number state | `world.ts`, `rng.ts` |
| `mage` | An actor plus the area he is in, his velocity, the dodge's rest counter, the aim lock's target (`lock`), mana (spent by casts, restored by food and potions, and coming back by itself), the steps counted toward his next point of mana (`regen`), the cast in progress, and the item he is eating or drinking (`using`) | `mage.ts` |
| `areas[id]` | Per area: the villagers and monsters standing there, and a per-prop state record, where a gathering spot keeps the day it was picked, a forest tree the cuts in its trunk (`cuts`) or the day it was felled (`felledDay`), and a prop a request has changed keeps its `stage` | `world.ts` (`AreaState`) |
| `spells` | The runes pressed so far, whether that combination has been cast, the spells he has found, the hints he holds, and the shots in flight | `spells.ts` |
| `progress`, `bag` | Gold, XP, unlock flags; item counts, how many of them were gathered on this trip out of town, the six hotbar slots and which one is in hand | `progress.ts`, `bag.ts`, `hotbar.ts` |
| `time` | The day, the minute of the day and the steps into it, whether today began late, and the gold and XP held at dawn | `time.ts` |
| `villagers` | The day the villagers last saw, and per villager: friendship points, what they have said, where they are on their route, and whether they have died | `villagers.ts` |
| `monsters` | Each monster's brain (home, target, where its hit is aimed, knockback), the globs in the air, the hit-feel state (pause and slow-motion steps left, frozen steps so far, presses kept, knockout timer) and the `calm` switch | `monsters.ts`, `hitFeel.ts` |
| `requests` | The day requests last saw, and per request that has opened: its status, whether the mage took it, a count for each thing it asks for, the day it opened and ended, and whether its villager has said their piece. Also the deeds done, and whether the villagers post daily jobs (`dailyJobs`, true in a new game) (see [Requests](#requests)) | `requests.ts` |
| `tower` | The brew on the bench (recipe, the game minute it began and the one it is ready, whether it is ready), the two quick slots, the furniture's layout: where each piece of the tower room the player has moved now stands, and which way it faces (`layout`), and the piece floating in front of the mage, if any, and which way it is turned (`held`); and the tower upgrades (`upgrades`: the ids built, in order, and the one on order with the day it was ordered) | `tower.ts`, `alchemy.ts`, `furniture.ts`, `upgrades.ts` |
| `garden` | The plots made so far, by `area:tx,ty` (each with its crop, the days it has grown, whether it is watered today and the day earth last fed it), and the day the plots were last brought up to | `garden.ts` |
| `story` | Whether the story runs at all (`guided`), the current beat, the town's name and whether the mage has given it, the walk into town still to go, the villager leading the way, the later beats that are over, and the week's tally (monsters beaten, gold earned) | `story.ts` |
| `defense` | The defenses standing in the town, the night in progress (wave, monsters out, the inn's health), the villagers inside the inn, the last night's result, and the signs of the night already shown today (`omens`) | `defense.ts` |
| `drops` | Every piece of a drop lying on the ground or flying to the mage, in whatever area it fell (`list`: its item and count, where it is and how high, its speed, steps since it popped out, bounces so far and steps it has been flying), and the next piece's id (`next`) (see [Drops](#drops)) | `drops.ts` |
| `crossing` | Steps left of the mage's walk through an exit, 0 when he is not on his way through one (see [The crossing and its circle](#the-crossing-and-its-circle)) | `world.ts` |

The camera, the effects that are playing, the notes on screen and which overlay is open are not in the World. They belong to the play scene and are not saved.

`stepWorld(world, intent)` is the only thing that changes a World during play. It runs every system once, in a fixed order, and returns the step's events. A system that runs later in the step can read what earlier ones reported: spells go off by reading the mage's `cast-end` event.

```mermaid
flowchart TD
  i["Intent for this step"] --> cr{"stepCrossing<br/>on his way through an exit?"}
  cr -- "yes: frozen, presses dropped,<br/>on the last step he is moved<br/>to the other area (area-changed)" --> out
  cr -- "no" --> hp{"stepHitPause<br/>hit pause or slow-motion beat?"}
  hp -- "frozen: keep the presses" --> out
  hp -- "live: intent plus kept presses<br/>(nothing while knocked out)" --> si["storyIntent<br/>a new game's walk into town replaces the keys"]
  si --> ci["carryIntent<br/>with a piece of furniture in the air he only walks;<br/>the keys as asked go to stepTower"]
  ci --> t
  t["stepTime<br/>the clock, going to bed, resting until dusk, the change of day"] --> st["stepStory<br/>a new day's beat, the town's name (intent.act),<br/>the villager who is leading walks on or waits"]
  st --> r["readRunes<br/>XP opens the second rune slot (or unlocks a rune),<br/>a rune key adds to the combination (with the staff in hand)"]
  r --> m["stepMage<br/>walk with easing, dodge, start a cast or fizzle<br/>(with the staff in hand), finish a cast"]
  m --> s["stepSpells<br/>finished casts go off and are noted in the grimoire,<br/>shots move and land"]
  s --> ls["stepStates<br/>lasting states wear down, Burning ticks"]
  ls --> td["stepTide<br/>Earth walls on the beach's tide ground set as banks,<br/>banks the sea has left come down,<br/>walkers and drops moved up out of the sea"]
  td --> hb["stepHotbar<br/>a hotbar slot taken in hand,<br/>food or a potion in hand eaten or drunk"]
  hb --> df["stepDefense<br/>day 3 unlocks defenses, the signs of the night,<br/>making, placing (the action key with a defense in hand) and taking back, traps and wards fire,<br/>the bell and the walk to the inn, dusk, the raid's waves and its boss, the night's end"]
  df --> rm["stepRemarks<br/>a villager a spell just soaked or muddied says so"]
  rm --> v["stepVillagers<br/>deaths, the morning's rest, walking their routes"]
  v --> n["stepMonsters: think, move, strike, read the hits"]
  n --> x["stepInteract<br/>what the interact key reached"]
  x --> k["stepTalk (talk.ts)<br/>a villager it reached says a line"]
  k --> g["stepGather<br/>picks the gathering spot interact reached<br/>(its item is spilled on the ground)"]
  g --> gd["stepGarden<br/>a new morning grows what was watered, earth and water spells<br/>on the ground, sowing and harvesting at the plot interact reached"]
  gd --> tm["stepTimber<br/>wind spells that landed on forest trees cut them,<br/>a tree cut through falls and spills its wood"]
  tm --> ls["stepLessons<br/>fire that landed on the rune stone burns its brambles off;<br/>using the bare stone teaches Wall"]
  ls --> dr["stepDrops<br/>a new day sweeps the ground; pieces in this area fall,<br/>bounce and settle; settled ones near him fly to him,<br/>and the ones that reach him go into the bag"]
  dr --> q["stepRequests<br/>new day: requests open and run out. Count this step's events,<br/>spoil, finish and pay<br/>stepTower: an upgrade ordered on an earlier day is built,<br/>the floating spell (stepFurniture, with the keys as asked),<br/>a brew comes ready, the bench hands over a potion,<br/>what a menu asked for (intent.act), a quick slot pressed<br/>storyAfter: this step's events end the current beat"]
  q --> e["stepExits<br/>on an exit: start a crossing (area-leaving)"]
  e --> tb["tidyBar<br/>the hotbar follows what the bag now holds"]
  tb --> d["remove actors at zero HP"]
  d --> out["events for this step"]
```

On a frozen step `world.step` still counts up but nothing else changes; `liveSteps(world)` is the number of steps really played. The steps of a crossing count as frozen too: `stepCrossing`, the first thing `stepWorld` does, holds the whole world still while `world.crossing` runs down, and presses made meanwhile are dropped, not kept as a hit pause keeps them. Only the area the mage is in is stepped. Rules must use the World's own random numbers (`rand(world.rng)`) and never `Math.random` or the time of day, so the same seed and the same presses always give the same game.

## Events

`src/game/events.ts` lists everything `stepWorld` can report, as one `GameEvent` union. The rules never draw or play a sound; they push events, and the scene reacts. `eventsOf(events, 'actor-hurt')` picks one type out of a step's list.

| Event | Reported when |
| --- | --- |
| `cast-start`, `cast-end` | The mage begins a cast, and when its cast time is up |
| `cast-cancelled` | A dodge cut a cast short. No `cast-end` or `spell-cast` follows |
| `spell-cast` | A spell goes off (same step as `cast-end`). A spray or a ring carries `at`: the middle of the ground it covers and its radius |
| `shot-burst` | A shot lands on something or runs out of range |
| `effect-landed` | An effect reaches an actor, a prop or a tile, whatever it then does |
| `actor-hurt`, `actor-healed`, `actor-died` | An effect changed an actor's HP. `actor-hurt` carries `weak` when it struck a monster's weak element, and `resisted` when it was of an element the monster resists (see [Monsters](#monsters)). A hurt villager's rest each morning also reports `actor-healed`, with `rest` as its source |
| `actor-pushed` | An effect shoved an actor |
| `hit-blocked` | An effect that would hurt or shove a monster bounced off its shell (the Shell Crab while it is tucked in): nothing was hurt or shoved, and no `hit` follows |
| `rune-pressed`, `rune-locked` | A rune key added to the combination, or was pressed before its rune is unlocked |
| `rune-unlocked` | The XP total a rune needs was reached (no rune has one today) |
| `level-up` | A reward's XP moved the mage up a level, with the level and the skill points he now has |
| `skill-learned` | A skill point was spent on a skill (the second rune slot is one), with the points left |
| `spell-fizzled` | Cast was pressed and no cast began: no runes (`empty`), a combination that means nothing (`unknown`), or too little mana (`mana`) |
| `spell-discovered`, `spell-hinted` | The mage cast a spell for the first time; he was given a hint for one |
| `dodge-start` | The mage begins a dodge step |
| `lock-on`, `lock-off` | The aim lock took a target; it let go, because the key was pressed again, the target got too far away or left, or it died |
| `monster-noticed`, `monster-windup`, `monster-strike` | A monster sees a target, starts its warning, and strikes. A boss's wind-up and strike carry `move`, the move it is making; a slam's strike (a brute's) carries `ax`, `ay`, where it lands |
| `spit-landed` | A glob came down, on someone or not, with its `radius`: a Capling's or a Drip Slime's, or a boss's boulder (the Slag Golem's hurl) |
| `monster-mended` | A mender's croak went out (the Balm Toad), with its radius and how many monsters it mended; each of them also reports `actor-healed` |
| `monster-called` | A boss's call brought monsters to its side, with their ids; each of them also reports `monster-arrived`, with the gate `called` |
| `hit` | Once per `actor-hurt`: the same hit with its tier, its direction and the pause it caused |
| `mage-down`, `mage-woke` | The mage reached zero HP; he woke again |
| `interact` | The interact key reached an actor, a usable prop or a garden plot (a `tile` target with the use `plot`) |
| `reaction`, `state-changed`, `prop-state-changed` | An element reacted with a lasting state (on an actor, or with `prop` on a prop that catches fire); an actor's or a prop's state changed, by a reaction or by wearing off (see [Lasting states and reactions](#lasting-states-and-reactions)) |
| `villager-remark` | A spell left a villager Wet or Muddy and they say their line for it over their head, with `feels`: `likes`, `dislikes` or `remarks` |
| `talk` | A villager says a line to the mage (same step as the `interact` that reached them). When the line is about a request it carries `request` and `about`: `ask`, `remind`, `thanks` or `sorry` |
| `request-opened` | A request became available on a new day (the ones of day 1 open silently with the World) |
| `request-taken` | The mage took a request: from the board, by being asked in talk, or by starting on it |
| `quest-tracked` | The quest tracker follows this request now, or (null) the story's goal again |
| `request-progress` | One of the things a request asks for moved on |
| `request-done` | A request was finished and paid (its `granted` and `friendship` events come in the same step) |
| `request-failed` | A request ended unfinished: `spoiled`, `expired`, or `closed` because its villager died |
| `request-cleared` | Something a request had put in the world (the fallen tree) was taken away again |
| `friendship` | A villager's friendship points changed |
| `area-leaving` | The mage stepped onto an exit and his crossing began, with the area he is leaving, the one he is going to, and where he stood |
| `area-changed` | The mage arrived in another area: on the last step of a crossing, when a new day woke him at home, or when the night brought him to the town. Only the first comes after an `area-leaving` |
| `granted` | `grant()` paid out a reward |
| `gathered` | A gathering spot was picked (same step as its `interact` and its `dropped`) |
| `dropped` | Something taken from the world was spilled as pieces at a spot, with the item and the whole count (a monster's drop, a felled tree's wood, a gathering spot's or a harvested crop's item) |
| `drop-landed` | A piece touched the ground; `bounce` counts its touches from 1 |
| `drop-pulled` | A settled piece near the mage started to fly to him |
| `drop-collected` | A piece reached the mage and went into the bag, with its item and count (its `granted` comes in the same step) |
| `plot-made`, `plot-watered`, `plot-fed` | An earth spell made a tile into a garden plot; a water spell watered one; an earth spell on a watered crop grew it a day there and then, with the crop and its growth |
| `sown`, `harvested` | A seed went into an empty plot; a ripe crop was picked, with the item and count (its `dropped` comes in the same step) |
| `plot-refused` | Nothing happened in the garden, with why: an empty plot and no seeds (`seeds`), a crop not watered today (`dry`), a watered crop not ripe yet (`growing`), or an earth spell with the garden already full (`full`) |
| `rock-chipped`, `rock-broken` | An earth spell chipped a rock in the mine and it still stands, with the chips so far and how many it takes; a rock broke, with the item and count it gave (its `dropped` comes in the same step) and `hole`, whether the floor's hidden hole was under it. Both carry `pause`, the steps of hit pause it started (0 when the mage did not chip it) |
| `floor-entered`, `floor-cleared` | The mage came onto a fresh floor of the mine, with its number, whether it is the deepest yet (`reached`), whether it is a new lift stop (`lift`) and how he came (`by`: the mouth, the lift or a hole); every monster on the floor is beaten, with where the far hole opened |
| `tree-cut`, `tree-felled` | A wind spell bit into a forest tree and it is still standing, with the cuts so far and how many it takes; a tree came down, with the item and count it gave (its `dropped` comes in the same step; the pieces pop out when the crown lands). Both carry `away`, the side it leans and falls to (1 east, -1 west, away from whoever cut it), and `pause`, the steps of hit pause it started (0 when the mage did not cut it) |
| `day-ended`, `day-started` | The mage went to bed or passed out, or a defense night was over, and the next morning began (both in the same step, in that order) |
| `bought`, `sold` | One item changed hands at the store, with the gold it cost or paid |
| `repaired` | A tower repair was paid for (the `granted` that follows carries its unlock) |
| `brew-started`, `brew-ready`, `brew-collected` | The bench took the ingredients; the game minute the brew is ready was reached (once); the mage took the potion |
| `upgrade-ordered`, `upgrade-built` | A tower upgrade was ordered at the smith's book and paid for, with the gold; it was built, on the first step of a later day (see [Tower upgrades](#tower-upgrades)) |
| `use-start`, `use-cancelled`, `item-used` | The mage began to eat or drink; a dodge broke it off and the item was kept; he finished and the item is gone (its effects land the same step) |
| `mana-restored` | An effect gave an actor mana |
| `quick-set` | An item was put in a quick slot |
| `act-refused` | Something a menu, a quick slot or the floating spell asked for was turned down, with why: `far`, `closed`, `gold`, `items`, `locked`, `done`, `brewing`, `not-ready`, `full`, `busy`, `spot` (a defense or a piece of furniture cannot stand there), `way` (a piece of furniture there would shut the mage off from the door, the bed or the bench) or `unknown` |
| `furniture-lifted`, `furniture-turned`, `furniture-moved`, `furniture-returned`, `furniture-tidied` | The floating spell (see [Moving the furniture](#moving-the-furniture)): a piece of the tower room's furniture rose into the air, with its prop id; the piece in the air turned, with its new facing; a piece was set down at a new spot, with its prop id, spot and facing; the piece in the air went back where it stood, with its prop id; every piece was put back where the room first has it |
| `defenses-unlocked` | Day 3 began (or a later day, for a World that skipped it): defenses can be made and placed |
| `defense-made`, `defense-placed`, `defense-lifted` | A defense was made from its materials and is in the pack; one was set down from the pack; one was taken back, with whether it went back in the pack |
| `held`, `bar-set`, `no-staff` | A hotbar slot was taken in hand; an item was put in a hotbar slot or taken off the bar; a rune was pressed with something other than the staff in hand |
| `defense-fired`, `defense-spent` | A trap burst or a ward pulsed, with the firings it has left; its last one was used and it is gone |
| `actor-slowed` | An effect with `slow` reached a monster |
| `night-omen` | A defense day shows a sign of its night, once each: `morning` as the day begins, `scout` the first time the mage is in the town before 6 PM, `dusk` once the bell has rung and he is in town. It carries the day and which night it is, from 1 |
| `rested` | The mage lay down at the bed on a defense day and got up at 6 PM, with the minute he lay down |
| `bell-rang`, `villager-sheltered` | 6 PM on a defense day; a villager went into the inn |
| `night-started`, `wave-started`, `monster-arrived`, `monster-fled` | Dusk on a defense day; a wave's first group is due; one of its monsters walked in at a gate (or, with the gate `called`, a boss called it up beside itself); a monster left alive when the night was won ran off |
| `boss-arrived`, `boss-fell` | The raid's boss walked in at a gate, with its health (it also reports `monster-arrived`); it was beaten, with the day |
| `barrier-raised`, `barrier-broken` | A root barrier came up (at dusk, or when placed mid-fight); monsters broke one down |
| `wall-banked` | An Earth wall's pillar raised on ground the beach's tide reaches set as a sandbank (see [The tide](#the-tide)) |
| `moat-made`, `moat-dried` | An earth spell churned a frost ward's ground into a mud moat (`longer` when it was mud already); the mud dried |
| `night-ended` | The night was decided: `won` or `lost`, with the monsters beaten, the inn's health, the reward, the gold lost and the villagers hurt and killed. `day-ended` follows four seconds later with the reason `defended` or `overrun` |

## The day loop

`src/game/time.ts`, with the calendar it counts in in `src/game/calendar.ts`. The clock turns steps into game minutes: 19 steps are one minute (`STEPS_PER_MINUTE`), so a full day from 6 AM to 1 AM lasts 6 minutes 1 second of real time (`DAY_SECONDS`). While a defense night is on (`nightOn`), a minute takes 63 steps instead (`NIGHT_STEPS_PER_MINUTE`, read through `stepsPerMinute`): the night's waves are timed in game minutes, and this keeps the fight as long in real time as it was tuned (from 9 PM to 12:40 AM is at most 3 minutes 51 seconds, longer only while a raid's boss holds the clock at 12:39, see [The defense night](#the-defense-night)). A defense day therefore lasts up to about 9 real minutes: under 5 until 9 PM, then the night. `world.time.minutes` counts from the midnight the day began on and runs past 1440 after midnight, so 1 AM is 1500. Nothing reads the real clock. The World is not stepped while an overlay is open, so the clock stops in every menu.

```mermaid
stateDiagram-v2
  [*] --> awake: new game, day 1 at 6 AM
  awake --> awake: each step, 19 steps to a game minute (63 on a defense night)
  awake --> night: sleep at the bed (day-ended, slept)
  awake --> night: the clock reaches 1 AM (day-ended, passed-out)
  night --> awake: slept, wake at 6 AM with full mana (day-started)
  night --> awake: passed out, wake at 10 AM with half mana (day-started, late)
```

The night is not a state the World is ever left in: `endDay` closes one day and sets up the next inside a single step, so a save never catches it half done. The next morning the mage is at home (the tower room's start spot, or the nearest free ground if someone is standing there), idle, with full health, with a full mana bar after sleeping or half of one after passing out, and every shot in flight is dropped. `day-ended` carries the gold and XP earned since dawn, which is what `dawnGold` and `dawnXp` are kept for.

`stepTime` runs first in the step, so every other system can read `day-started` in the step it happens and do its morning work there (a counter that ticks down overnight, a villager going back to work). For the time of day they read `world.time` through `phaseOf` (day, evening from 6 PM, night from 9 PM). The week is derived from the day count by `calendar.ts`: `dayOfWeek` and `weekOf`. A defense night comes every third day (`DEFENSE_EVERY`), the first on day 4 (`FIRST_DEFENSE_DAY`; day 1 is only the afternoon the mage arrives), so the nights fall on days 4, 7, 10 and so on. `isDefenseDay`, `daysToDefense` and `nightNumber` (which night a defense day's is, from 1) read that. `closesWeek` is true for a night that falls on a week's seventh day; the week's page follows only that one. Days keep counting after day 7.

Going to bed is an `Intent`: `sleep` is honoured only when a bed is within reach (`nearBed`), and not at all on a defense day until its night is over. That day is ended by `defense.ts` instead, through the same `endDay`, with the reason `defended` or `overrun`. The player never presses it directly. Using the bed reports `interact`, the play scene opens the sleep question, and a yes puts `sleep` on the next step's intent.

**Resting until dusk.** On a defense day the bed offers a rest instead. `canRest` is true by the bed, on a day whose night is still to come, before 6 PM (`EVENING_START`), with the mage on his feet. The sleep question then reads "Lie down?" with "Rest until 6 PM", and a yes puts `rest` on the next step's intent. `stepTime` moves the clock straight to 6 PM, fills his health and mana, and reports `rested`; the play scene brings the screen up from black over 24 steps (`FADE_STEPS` in `play.ts`). The day goes on from there: the bell, dusk and the night. A hit pause keeps a `rest` press the way it keeps `sleep`. After 6 PM on that day the bed only shows a toast. The rest exists so the player can skip the hours between the morning and the evening of a defense day, when nothing else asks for them. That it fills health and mana is a placeholder.

```mermaid
sequenceDiagram
  participant P as Player
  participant S as PlayScene
  participant W as stepWorld
  participant G as saving.ts
  P->>S: E at the bed
  S->>W: Intent (interact)
  W-->>S: interact, use bed
  S->>S: push SleepOverlay
  P->>S: Sleep until morning
  S->>W: Intent (sleep)
  W-->>S: day-ended, day-started
  S->>G: saveGame(world), the new morning
  S->>S: push DaySummaryOverlay
  P->>S: Start day 2
```

Stand-ins and placeholders, none of them decided: the 6 AM start, the 10 AM late wake, the evening and night hours; sleeping is allowed at any hour; passing out restores health like sleep does. How the day looks is in `src/scenes/day.ts`: `skyColour(minutes)` is a colour that runs from a warm dawn through plain daylight to sunset and a blue night, which the [HD stage](#lights-and-shadows) lights the world with, and the clock panel, top right, shows the day and the time in ten-minute steps (in red for the last hour). With touch buttons on screen it sits under the menu buttons; the HUD's list of taken requests starts under it (`clockBottom`). The tower's room is lit on the stage by lights of its own: the fire in the fireplace, which swells and sinks slowly with the World's step count and carries the room after dark, and a pool of daylight or moonlight under each window (see [Rooms on the stage](#rooms-on-the-stage)). The room's two windows show the sky for the hour: `windowMix(minutes)` picks two of the four pictures in `assets/props/tower-window.png` (dawn, day, dusk and night) and how far to fade from the one to the other. Dawn is the whole picture at 6 AM, day from 7:30 AM to 5 PM, dusk at 7 PM and night from 9 PM, with fades between. The days left until the defense night are on the day's summary. The colours and the windows' hours are Claude's pick.

## Saves

A save is the World as JSON in an envelope that names the game and the version: `{ game, version, world }`. `src/game/save.ts` writes and reads that text and is pure. `src/engine/storage.ts` keeps text in the browser's local storage and knows nothing about the game. `src/scenes/saving.ts` joins the two into the one save slot.

```mermaid
flowchart LR
  morning["'day-started'<br/>PlayScene.onDayEvents"] --> save
  quit["Save and quit<br/>pause menu"] --> save
  hidden["page hidden or closed<br/>main.ts calls scene.leave()"] --> save
  newgame["New game<br/>title screen"] --> save
  jump["a Jump to point, as it plays on<br/>from the title screen, dev build"] --> save
  look["never saved, keep: false:<br/>a snapshot a link or build opens in,<br/>a jump from Cheats, a pasted moment"]
  save["saveGame(world)<br/>scenes/saving.ts"] --> text["saveText(world)<br/>game/save.ts"]
  text --> store["writeText<br/>engine/storage.ts, localStorage"]
  store --> read["readText"] --> load["loadSave(text)<br/>parse, upgrade by version, fill,<br/>drop monsters with no brain, check"]
  load -- "a World" --> cont["Continue<br/>title screen"]
  load -- "null" --> none["no Continue offered"]
```

The game saves each morning and whenever the player leaves, so a save can hold a day in full flight: a cast half done, shots in the air, the clock part way through a minute. A loaded World plays on exactly as the original would have, which the property tests check through the real save text.

`loadSave` never throws. It returns null for text that is not a save, for a save from a newer build, and for an older save with no upgrade path. An older save is brought up one version at a time by `UPGRADES`; whoever bumps `WORLD_VERSION` adds the step for the version they leave behind. Saving began at version 6, so a World from before it is dropped. The World is at version 20: the step from 6 hands the mage his staff and sets up the hotbar, the step from 7 gives a game saved before the story the `rune-earth` flag, which the step from 10 drops again (such a save gets a plain world's `story` slot: not guided, the town already named), and the step from 8 takes the three monsters that used to live at the town's forest edge (`town:edge-...`) off the map with their brains, the step from 9 does nothing, since a game saved before the garden gets an empty one when the missing slot is filled in, and the step from 10 gives the save the second rune slot (`rune-slot-2`; it could always press two runes) and drops the old `rune-earth` and `rune-wind` flags, since every rune is known from the start, and the step from 11 sets `requests.dailyJobs` from whether the save is a guided game (`story.guided`), so a game started from New game gets daily jobs from its next morning and a plain world stays without, and the step from 12 does nothing, since a game saved before the crossing was never on its way through an exit and gets a new World's `crossing` of 0 when the missing field is filled in, and the step from 13 does nothing, since a game saved before drops had nothing lying on the ground and gets an empty `drops` slot when the missing slot is filled in, and the step from 14 does nothing, since a game saved before the quest tracker follows the story's goal and gets a new World's `requests.tracked` of null when the missing field is filled in, and the step from 15 makes the second rune slot's old flag (`rune-slot-2`) the skill Twin runes, given free, and drops the flag; the level comes from the XP the save holds, so it has a point to spend for each level it has passed, and the step from 16 does nothing, since a game saved before shapes were learned gets a new World's `spells.shapes`, all four, when the missing field is filled in, and the step from 17 does nothing, since a game saved before lasting states holds none and gets a new World's empty `states` slot when the missing slot is filled in, the step from 18 does nothing, since a game saved before props held states gets an empty table for them the same way, and the step from 19 does nothing, since a game saved before the mine has been to neither it nor the mountain and gets a new World's `mine` slot and the two areas' slots when they are filled in. After upgrading, the save is given anything a new World has and it lacks, one level deep (a system's slot, a field of a slot, an area), so a field or an area added without a version bump (the beach was) does not break older saves (the tower upgrades' slot, `tower.upgrades`, came in that way, with no bump). Last it checks the few fields the game cannot start without. It is not a full check: a damaged save that is still well-formed JSON can load with a bad value in it.

A `PlayScene` made with `keep: false` never saves; the asset lab's test ground is one, so trying spells there cannot overwrite the player's game. In the dev build so are the game a page opens in from a snapshot, a game jumped into from the Cheats menu and a pasted moment (see [Playtest menus, snapshots and moments](#playtest-menus-snapshots-and-moments)), so a preview page never takes the place of a saved game. Moments are kept apart from the save slot, under `spellhaven.moments`.

Where the browser gives the page no storage, `storage.ts` keeps the text in memory until the page closes, and the title screen says so. Whether the published artifact page keeps local storage has not been checked from inside that page.

## Areas

`src/game/area.ts` defines an `Area`: one map the mage can walk on. It is fixed data and is never saved. `src/game/areas/town.ts` is the town (48 by 28 tiles), `areas/hill.ts` the tower's hill (32 by 22), `areas/forest.ts` the forest (40 by 24) and `areas/beach.ts` the beach (44 by 26); `areas/tower.ts` is the one small square room inside the mage's tower, 9 by 9 tiles and smaller than the screen, so the play scene centres it (see below). The room is one picture drawn as a prop (the square floor, the straight back wall behind it and the tops of the side and front walls), and unseen solid props (`edge-...`) block everything outside the floor, leaving only the floor and the doorway to walk on. `areas/index.ts` lists every area by id. A tile is 32 pixels. All the layouts and their collision boxes are stand-ins. `canStand` asks whether feet fit at a point: the map's edge, water, solid props and living actors stop them. It does not look at every prop of the area (the forest has over a hundred solid ones): `solidColumns` sorts each prop list's solid props once into 64-pixel strips of the map, by the strips their blocked ground reaches, keeps them per list, and sorts again if the list grows. `canStand` checks only the strips the feet reach.

Terrain is stored on the tile corners: a grid of points, each one grass, dirt, cobble, water, forest floor, planks, sand, stone (the bare rock floor of the mountain and the mine) or rock (the mine's solid walls, which nothing walks or flies through: `canStand` and `blocksShot` stop at it). Maps lay it with four tools in `area.ts`. `paint` fills an exact block. `stroke` lays a road or footpath along a line of points, `blob` a rounded patch and `patch` a block that spills unevenly past its edges. The last three wobble their edges with `spotHash`, a fixed hash of the spot, so nothing is a ruler-straight box and every game still gets the same map. A stroke never thins below what keeps the road in one piece, and a patch never covers less than its block. In the town the square is cobbled, the cobbles run a little way out along each road and then give way to dirt lanes that wind, and footpaths lead to the doors.

`src/game/ground.ts` turns the corners into pictures, and the play scene draws what it returns (through a kept picture of the whole ground, below). `groundLayers(area, tx, ty)` gives a tile's pictures, bottom first. Each terrain has a 16-tile atlas that blends it with grass, with wavy borders, picked by which corners are that terrain (corner tiles, also called Wang tiles): index = NW×1 + NE×2 + SW×4 + SE×8. Where two terrains that are not grass meet in one tile they are layered in the order planks, forest floor, stone, sand, dirt, cobble, water (`LAYER_ORDER`): the lowest is drawn blended with grass over every corner that is not grass, and each one above it is laid on top from a copy of its atlas with the grass cut away (`sand-over`, `dirt-over`, `cobble-over`, `water-over`; planks and forest floor have none, which is why they are lowest). So a dirt path can run straight onto the cobbles, across the forest floor or out onto the sand with no strip of grass between. The mine's walls are one exception: a tile whose corners are only stone and rock, with some rock, is drawn with one cell of `cave.png` (`caveCell`), its own atlas of the rock wall rising from the stone floor, whose index counts the corners that are rock; rock is never laid next to any other terrain. The shore is the other: a tile whose corners are only sand and water, with both there (`shoreCell` gives its index, null for any other tile), is drawn with one cell of `shore.png`, its own atlas of the sea meeting sand with foam along the line, whose index counts the corners that are water (NW×1 + NE×2 + SW×4 + SE×8). The waves on it move: `shore-waves.png` holds twelve see-through atlases laid out the same way, one under the other, each holding only the pixels a wave changes (a crest crosses the water, breaks on the foam line, runs a few pixels up the sand and slides back, leaving wet sand that dries). `waveLayer(area, tx, ty, t)` picks a shore tile's cell for a moment `t` in steps, at 5 frames a second (`WAVES`), so the loop takes 2.4 seconds; every shore tile, tide pool included, shows the same frame at once. Wes asked for the waves to move; their look and timing are Claude's pick. Where grass is in the tile too, the usual layering applies (sand blended with grass, then `water-over`). A tile whose four corners are the same terrain is drawn with one of that terrain's plain tiles (`grass-fill` and so on, a strip of five or so that all join each other), picked by `spotHash`, so open ground does not repeat one tile. The cobbles have one plain tile, all grey, and `stonesAt` picks which of its sixteen stones are cream on each tile (about one in six, by the hash of the tile and the stone), drawn over it from `cobble-stones.png`; `cobble-stones.json` says where each stone goes. A stone that reaches into the next tile is only coloured when that tile is plain cobble too, so none is cut off at the paving's edge. `decalAt` puts a small detail on some plain tiles (a tuft, a daisy, buttercups or a pebble on grass, pebbles and twigs on dirt, moss on cobbles, leaves, mushrooms and twigs on the forest floor, pebbles, a starfish or seaweed on sand, a lily pad on water, but never on the water of an area that has any sand, so ponds get lily pads and the sea does not), at a spot inside the tile that is also fixed by the hash. Details are only looks: they are not props and block nothing. `tests/area.ts` checks that every tile of every area has pictures the art holds.

```mermaid
flowchart LR
  paint["paint, stroke, blob, patch<br/>lay corner points"] --> corners["area.corners"]
  corners --> layers["groundLayers(area, tx, ty)<br/>ground.ts: sheets and cells, bottom first"]
  corners --> decal["decalAt(area, tx, ty)<br/>a detail on some plain tiles"]
  corners --> stones["stonesAt(area, tx, ty)<br/>which paving stones are cream"]
  layers --> tiles["drawGroundTiles<br/>groundView.ts"]
  stones --> tiles
  decal --> tiles
  tiles --> ground["GroundCache<br/>the area's ground as one picture"]
  ground --> drawGround["PlayScene.drawGround"]
  corners --> waveL["waveLayer(area, tx, ty, t)<br/>a shore tile's wave cell for this moment"]
  waveL --> waves["GroundCache.waves<br/>each frame, over the kept picture"]
  waves --> drawGround
  corners --> canStand["canStand(area, x, y, feet, others)<br/>map edge, water, solid props, living actors"]
  props["area.props<br/>sprite, base point, solid box, use, plant, tree"] --> strips["solidColumns<br/>solid props sorted once into 64 px strips"]
  strips --> canStand
  canStand --> move["moveActor<br/>one axis at a time, so walkers slide along walls"]
  props --> propAt["propAt, shotPropAt, blocksShot<br/>a prop's hit box and the edge stop a shot, water does not"]
  exits["area.exits<br/>a strip of ground, a target area and spot"] --> exitAt["exitAt"]
  exitAt --> crossing["stepExits starts a crossing,<br/>stepCrossing moves him when it ends"]
  spawns["area.spawns<br/>named spots, some naming a monster<br/>(the forest's and the beach's: the town has none)"] --> place["placeMonsters (monsters.ts)"]
  spawns -- "marked returns" --> back["returnMonsters (monsters.ts)<br/>each morning"]
```

Apart from the waves on the shore and the beach's tide, the ground never changes during play, so it is drawn once and kept. The tide changes which corners are water a couple of dozen times a day; each time `areaIn` gives a new `Area` (see [The tide](#the-tide)), and the cache draws it afresh as it would a new area. `GroundCache` (`src/scenes/groundView.ts`) draws the whole ground of an area with `drawGroundTiles` (each tile's layers, then the cream paving stones, then the details) onto a canvas the size of the area. Each frame `drawWorldHd` asks `GroundCache.of(area)` for that picture and hands it to `HdView.begin`, which sends it to the [HD stage](#the-hd-stage) as the ground plane's picture only when the area or the picture has changed. The cache holds one area at a time: walking into another area draws that one afresh. The dev build's `drawAreaMap` (the drive tool's `mapshot`) goes through the same cache with `PlayScene.drawGround`, which copies a window of the picture with one `drawImage`; `windowOn` works out that window: one that hangs over the picture's edge is cut to what is there, and one that misses it copies nothing. It is pure, and `tests/groundView.ts` checks it. In Node, where there are no canvases, nothing is kept and the tiles are drawn straight. The waves are the one part drawn every frame: `GroundCache.waves` with `world.step`, which lists the area's shore tiles once (when the area changes) and draws the `waveLayer` cell of each one inside the part of the map the screen sees, onto the stage's `lit` sheet over the ground. An area with no shore draws nothing more. The picture and the waves are looks only and are not saved.

```mermaid
flowchart LR
  frame["drawWorldHd, each frame<br/>GroundCache.of(area)"] --> held{"is this area's<br/>picture held?"}
  held -- "no: a new area" --> redraw["drawGroundTiles over the whole area<br/>onto a canvas the area's size"]
  redraw --> pic
  held -- "yes" --> pic["the picture"]
  pic --> begin["HdView.begin<br/>sent to the stage as the ground plane's picture<br/>when the area or the picture changed"]
  frame --> wv["GroundCache.waves(world.step)<br/>one wave cell per shore tile in view,<br/>on the stage's lit sheet"]
```

A `Prop` is something that stands still: a sprite, the point where it meets the ground, an optional `solid` box, an optional `hit` box, an optional `use` name that the interact key reports, optional `stages` (other sprites a request can switch it to, see [Requests](#requests)), an optional `upgrade` (a tower upgrade's id: the prop is drawn only once that upgrade is built and is never solid, see [Tower upgrades](#tower-upgrades)), an optional `plant` that makes it a gathering spot (next section), an optional `tree` that names a row of `data/trees.ts` (every oak and pine in the town, on the hill and in the forest carries one; only the forest's can be cut, see [Wood cutting](#wood-cutting)), an optional `face` and `faces` for furniture that can be turned (see the tower's room below), and `movable` for furniture the player can move (only the tower room's pieces, see [Moving the furniture](#moving-the-furniture)). When the mage's feet enter an `Exit`'s strip he starts a crossing, and when it is over he stands at the exit's spot in another area; shots in flight are dropped (see [The crossing and its circle](#the-crossing-and-its-circle)). Exits come in pairs: the east end of the town's road leads to the west end of the forest's path and back, the west end of the town's lane to the east end of the hill's path and back, the bottom of the town's south road (`to-beach`, below the spot where the story walks the mage in and below the night's south gate) to the top of the beach's road, whose `to-town` strip leads back onto the south road facing north, and the strip under the tower's door on the hill leads into the tower room, whose doormat leads back out. `tests/forest.ts` walks every area from its start and checks that each exit, spawn point and usable prop can be reached. `actorAt` finds the living actor whose hurt box covers a point (a monster's body, anyone else's feet, see [Actors and the mage](#actors-and-the-mage)), which is how a shot finds its target. `shotPropAt` finds the prop a shot lands on: the one whose hit box covers the point, where `hitBox(prop)` is its `hit` box when it has one and its `solid` box otherwise. Only Wick's lantern has a `hit` box so far: its post blocks 8 by 5 pixels of ground, far too little to aim at, so spells land on 24 by 22 pixels round its foot while walking still uses the post (the numbers are placeholders). `propAt` stays the walking test and never looks at `hit`.

**The town and the tower's hill.** The mage and the villagers are drawn about a tile tall, so buildings are several tiles across and a door is taller than the people who use it. Every building faces south with its door in the middle and is seen from a high three-quarter camera: the roof from above, the front wall below it, in the same flat outlined style. The request board, the store's stall, the well, the barrel, the hay bale, the lamp posts, the signs (the building signs and the plain signposts that point the way out of an area), Wick's lantern, Maren's hearth (a ring of stones with a pot on a tripod over the fire, beside the inn) and Isolde's forge (a square stone furnace with a brick chimney, its mouth facing south, beside the smithy) are drawn the same way. The fence is not redrawn from that camera (a redraw came out too low and flat), and nor are the organic or already top-down things: the trees, bushes, rocks, stumps, flowers, the garden plots and cabbages, the fallen tree, the gathering spots, the beach's props and the defenses. The town has four, each with its own sprite: the inn on the north side of the square (six tiles wide, two storeys), Old Fen's cottage by the lane, the smithy on the road to the forest and Tobin's farmhouse by his field. A building's `solid` box is the ground under its walls, the bottom two tiles or so of the sprite, so a walker can go behind it and is hidden by it. `DOORS` in `town.ts` gives the spot at each front door and at the smithy's anvil (the smithy's picture has no anvil drawn, so Isolde stands at an empty spot beside the door); the villagers' routes in `data/villagers.ts` are built from those points, so moving a building moves the people who live there. The important buildings each have a sign beside the door: the inn, the smithy, the store and the tower. Homes (the cottage and the farmhouse) have none. Every sign is the same post and hanging board with a different icon (a mug, an anvil, the mage's star), drawn by `scripts/signs.py` (the store's is a coin); a new sign is one more icon in that script. The well, the request board and the store's stall (a stand-in for a store building, on the square's north-east corner) stand on the square, and lamps, barrels, fences, hay and flowers dress the rest (flowers are not solid).

The tower is not in the town. It stands on its own map, the hill (`areas/hill.ts`): a clearing ringed by pines with the tower (five tiles wide, nine tall) in the middle, a path from its door down to the east edge, and a pond. The tower prop keeps the `tower-door` use, and `TOWER_DOOR` is the spot in front of the door; one step further in, the `to-tower` exit leads into the room, and leaving the room puts the mage back below the door. Nothing spawns on the hill. Five props on the tower (`up-<id>`, placed by `onTower` against the tower's own sprite) are what the upgrades add to its outside, drawn only once built.

**The tower's room.** The floor is a rectangle from (32, 64) to (256, 264) (`ROOM`), with a straight brick back wall 64 pixels tall above it. The side walls and the front wall show only as thin strips of wall top, and the front one has a doorway 32 pixels wide in its middle (`DOOR` is half that). Five unseen solid props (`edge-top`, `edge-w`, `edge-e`, `edge-sw`, `edge-se`) block everything outside the floor and leave the doorway open. `scripts/tower.py` draws `assets/props/tower-room.png` (288 by 288) from the same numbers, with no window or fireplace in it. In the middle of the back wall stands the fireplace (`FIREPLACE`, its base point), with a window either side (`WINDOWS`, the top-left corner of each window's 32 by 48 picture), the two mirror images about the room's centre line. The alchemy bench is by the wall on the left (`BENCH`), a plant in the back-left corner, the bookshelf in the back-right corner, the bed lower right, a rug in front of the fire with an armchair to its right and a tea table beside the armchair, and the doormat at the door. The rug and the doormat lie flat: their ground line is their top edge, so anyone standing on them draws over them. The windows and the fire are not props: `scenes/towerView.ts` draws them, as described under [The day loop](#the-day-loop) and [The store, the alchemy bench and eating](#the-store-the-alchemy-bench-and-eating). The layout is a stand-in and Claude's pick. That is where each piece first stands: the player can move and turn the rug, armchair, plant, bookshelf, bench, bed and tea table (see [Moving the furniture](#moving-the-furniture)); the fireplace, windows, doormat and walls stay put.

Every piece of the room's furniture can face four ways: the armchair, plant, bookshelf, bench, bed, tea table, rug and doormat. A prop's own `sprite`, size, base point and `solid` box are its south view, toward the camera; `faces` holds a `Facing` (sprite, size, base point, blocked ground) for each other way, and `face` says which way it faces, south when left out. Two pure helpers in `area.ts` read them: `faces(prop)` lists the ways it can face, south first and then clockwise, and `faced(prop, face)` gives a copy turned that way, with that facing's sprite, size, base point and blocked ground on the same spot. A facing it has no art for gives it back unchanged, and the copy keeps the south view in `faces.s` so it can be turned back. In `areas/tower.ts`, `piece(id, name, x, y, solid, side, use?)` builds a piece of standing furniture with all four facings: the art is `props/<name>.png` facing south and `props/<name>-e.png`, `-n.png` and `-w.png` for the rest, and every size and base point, the south view's included, comes from `assets/props/facings.json`, which `scripts/tower.py` writes when it cuts them. `solid` is the ground it blocks facing south, and facing north too, no wider than that picture; `side` is the ground it blocks facing east or west. These six pieces (armchair, plant, tea table, bed, bookshelf, bench) are drawn from a high three-quarter camera looking down on them, higher than the front-on view of the buildings outside. `turns(prop)` gives the flat rug and doormat their east, north and west facings, their pictures turned, blocking nothing. The fireplace is built into the wall and has only its south view. The room places everything facing south; the player turns a piece while floating it, and the facing is kept in the World (see [Moving the furniture](#moving-the-furniture)).

```mermaid
flowchart LR
  prop["a Prop<br/>sprite, w, h, foot, solid: the south view<br/>faces: e, n, w"] --> faced["faced(prop, face)"]
  faced -- "art for that facing" --> turned["the same prop on the same spot<br/>that facing's sprite, size, foot, solid<br/>face set, south kept in faces.s"]
  faced -- "no art for it, or already facing it" --> same["the prop unchanged"]
  turned -- "faced(turned, 's')" --> prop
```

The beach (`areas/beach.ts`) lies south of the town, down its south road; a plain signpost (`sign-beach`) stands by the road in the town. It has grass and trees along the top where the road comes in, then sand with beach grass (walked through), rocks, a rowboat and a driftwood log, a grassy headland in the east, a tide pool, a cove, the tidal flats (the low sand above the sea, which the evening tide covers), a creek running up from the sea in the east to a hollow, the net flat, where Isolde's nets lie, and the sea along the bottom with three rocks standing in it. The sea comes and goes over the sand once a day (see [The tide](#the-tide)). Its gathering spots are seashells, salt crusts and driftwood (next section); four more seashells (`flat-1` to `flat-4`) lie out on the flats and can only be reached while the sea is out. Three Shell Crabs live on the sand (spawn points `west-1`, `cove-1` and `pool-1`, at the far ends of the sand and by the tide pool, well away from where the road comes in), each marked `returns`, so one beaten is back the next morning (see [Monsters](#monsters)). Nobody lives there. Its layout and what it holds are stand-ins, Claude's pick and not reviewed.

```mermaid
flowchart LR
  room["tower<br/>the square room: fireplace, bench,<br/>shelf, bed, armchair, upgrades once built"] <-- "the tower's door / doormat" --> hill["hill<br/>the tower, tower-door"] <-- "west lane / hill path" --> town["town<br/>inn, cottage, smithy, farmhouse,<br/>well, board, stall, order book, villagers"]
  town <-- "east road / forest path" --> forest["forest<br/>gathering spots, monsters"]
  town <-- "south road / beach road" --> beach["beach<br/>gathering spots, Shell Crabs"]
```

### The crossing and its circle

Walking through an exit takes a moment, and the screen closes on the mage in a circle and opens on him again in the new area. The rule side is in `world.ts`. When `stepExits` finds him on an exit (and no defense night is on) it does not move him: it sets `world.crossing` to `CROSS_STEPS` (34) and reports `area-leaving`, with the two areas and where he stands. From the next step `stepCrossing`, the first thing `stepWorld` does, holds the whole world still while the count runs down. Those steps count as frozen, like a hit pause's, so `liveSteps` does not move, and presses made meanwhile are dropped. On the last of them he is put in the other area at the exit's spot (or the nearest free spot, through `roomNear`), facing the exit's way, the shots and globs in flight are dropped, and `area-changed` is reported. The count is part of the World, so a save made mid-crossing arrives when it is loaded. The other two ways he changes area, waking at home on a new day and being brought to the town at dusk on a defense night, have no crossing.

The circle is looks only: `src/scenes/iris.ts`, drawn by the play scene. Its centre is the middle of the mage's body, `IRIS_UP` (15) pixels above his feet; on the [HD stage](#the-hd-stage) his place on the screen comes from `HdView.spot`, in the flat game from the camera. `irisRadius` gives its radius. Closing is read straight from `world.crossing`, so it needs no state of the scene's: the circle shrinks from the whole screen to a small circle round him (22 pixels), holds there a moment, then shuts. On `area-changed` the scene sets its own count, `iris`, to `IRIS_OPEN_STEPS` (38): the circle pops open to the same small circle round him in the new area, holds, then grows until the whole screen shows. That count runs down every scene step, also under an open menu or a line of talk, and a new day clears it. Inside the tower's room the stage draws everything bigger (`HdView.scale`), and the small circle is as much bigger. `drawIris` paints black over the whole screen but the circle, one row of game pixels at a time, so its edge is as hard as the sprites'. It covers the world and the HUD; the HUD's words, on the sharp text layer, are clipped to the same circle. Overlays (menus, the talk box, story cards) are drawn over it. `sound.ts` plays `iris-close` on `area-leaving` and `area-change` on `area-changed`, as he arrives.

```mermaid
sequenceDiagram
  participant W as stepWorld
  participant S as PlayScene
  participant I as iris.ts
  W->>W: stepExits: he is on an exit, crossing = CROSS_STEPS (34)
  W-->>S: area-leaving
  S->>S: play iris-close
  loop 26 frozen steps, presses dropped
    W->>W: stepCrossing: crossing counts down, nothing else moves
    S->>I: irisRadius(crossing): the circle closes on him, holds, shuts
  end
  W->>W: last step: he is moved to the other area, flights dropped
  W-->>S: area-changed
  S->>S: play area-change, drop effects and notes, iris = IRIS_OPEN_STEPS (38)
  loop 38 scene steps
    S->>I: irisRadius(0, iris): the circle opens on him, holds, grows to the whole screen
  end
```

## The tide

Decided by Wes (2026-12-18): the sea on the beach comes in and goes out once a day (out each morning, in by the evening); low water uncovers finds, the extra seashells out on the flats, reachable only while the sea is out; and an Earth Wall in the water's way hardens into a sandbank that holds the sea back until it goes out again. `src/game/areas/sea.ts` is the ground side and `src/game/tide.ts` the steps. Nothing about the tide is saved: it is worked out from the clock and the pillars standing.

- **Heights.** An area with a tide has `Area.sea`, one height per corner point, built once when its map is made (`seaHeights`): 0 for the sea itself (water joined side by side to the bottom edge of the map, `seaCorners`), the distance in tiles from that sea for sand, and `NEVER` for everything else (grass, the road, the tide pool), which the tide never covers. The beach's map then lowers some of it by hand: `carve` cuts the creek and `hollow` scoops out the net flat, so the sea reaches the flat, far up the beach, only through the creek's narrow neck (`CREEK_NECK`, `NET_FLAT` in `areas/beach.ts`).
- **Level.** `tideLevel(minutes)` rises from `LOW_LEVEL` at `LOW_TIDE` (6 AM, the day's start) to `HIGH_LEVEL` at `HIGH_TIDE` (7 PM) along half a wave, slow at each end, and goes back down the same way after (`tideFalling`).
- **What it covers.** `covered(area, level, dams)` spreads from the sea's corners over every sand corner lower than the level that it reaches through others like it, side by side. The corners within `DAM_REACH` of a standing pillar of a wall with Earth among its runes (`holdsWater`, `damsOf`) are dams it cannot cross. So an Earth wall across the creek's neck keeps the flat behind it dry.
- **The area as this World has it.** `here.ts`'s `areaIn` hands an area with `sea` to `tideArea`, which gives the fixed area with the covered corners turned to water and without the gathering spots under them. It is kept by which corners are wet (`withSea`), so the same tide gives the same `Area` and the ground is not drawn again; and per World by the minute and the Earth pillars standing. Walking, standing, reaching, drops, spells and drawing all read the area through `areaIn`, so they see the sea where it is without knowing about the tide: the water blocks feet, a covered shell is neither drawn nor reached, and the shore tiles and their waves follow the water's edge. `sea.ts` sits under `areas/` because `here.ts` may import only the maps and tables (`tests/layers.ts`).
- **The step.** `stepTide`, right after `stepStates`, on the beach: an Earth wall raised there this step (`wall-raised`) of which any pillar holds ground the tide reaches (the lowest corner within `DAM_REACH`, `lowestAt`, under `HIGH_LEVEL`, unless the sea is already going back down past it) sets as a sandbank, all of its pillars: their state becomes `BANKED` (`actors.ts`), `stepWalls` leaves them standing past `WALL_STEPS`, and each reports `wall-banked`. A whole bank comes down (`wall-fell`) once the tide is falling and its level is under the lowest ground any of its pillars holds. Then anyone in the water (the mage when he is there, and every walker of the beach) and every drop lying in it is moved to the nearest dry spot (`dryNear`, wider rings than `roomNear`'s, since the dev tools can move the clock on hours at once).
- **Isolde's nets.** The daily job `daily-nets` (see [Daily jobs](#daily-jobs)) has the request goal kind `tide` (`{ kind: 'tide', prop }`): its prop must stay dry until the tide turns. `stepTideGoals` in `requests.ts` reads it every step wherever the mage is: the sea over the prop (`underTide`) fails the job as spoiled (the nets go to stage 2, tangled), and the tide turning (`tideTurns`, the first step of `HIGH_TIDE`) with the prop dry finishes it. Nothing is reported for the turn itself, so a day left alone has no events. The job is only offered to a mage who knows the Wall shape.
- **Looks and sound.** The ground follows the water (above). `wall-banked` plays `bank-set` (wet sand slapped down, a splash) and the sound `wall-bank`; a banked pillar holds `sandbank` (a ring of wet sand round its foot and the sea lapping at it) on top of its usual look (`ParticleFx.pillars`).

```mermaid
flowchart TD
  clock["world.time.minutes"] --> lvl["tideLevel<br/>low 6 AM, high 7 PM"]
  pillars["Earth pillars standing on the beach"] --> dams["damsOf<br/>corners within DAM_REACH"]
  heights["Area.sea<br/>heights over the sea (seaHeights, carve, hollow)"] --> cov["covered(area, level, dams)<br/>spread from the sea over lower sand"]
  lvl --> cov
  dams --> cov
  cov --> ta["tideArea<br/>covered corners turned to water,<br/>gathering spots under them gone"]
  ta --> ai["areaIn (here.ts)<br/>walking, reach, drops, spells, drawing"]
  raised["wall-raised on the beach"] --> st["stepTide"]
  st -- "Earth, on tide ground" --> bank["pillars BANKED<br/>(wall-banked), outlast WALL_STEPS"]
  st -- "falling, below the bank's lowest ground" --> fall["the bank comes down (wall-fell)"]
  st --> dry["walkers and drops in the water<br/>moved up onto dry sand"]
  ta --> req["stepTideGoals (requests.ts)<br/>nets under water: spoiled<br/>dry when the tide turns: done"]
```

Placeholders, all Claude's picks: the levels and hours (`LOW_LEVEL`, `HIGH_LEVEL`, `LOW_TIDE`, `HIGH_TIDE`), `DAM_REACH`, the beach's shape (the flats, the creek and the net flat), where the four flats shells lie, the look of a bank and its sound, and the nets job's numbers and words.

## The forest, the bag and gathering

`src/game/areas/forest.ts` is the forest: forest floor thick with trees, grass clearings joined by a dirt path, a pond, and monsters in its clearings and the south grove (see [Monsters](#monsters)). It is one map about as big as the town, which is decided; its layout, where it joins the town and what grows there are stand-ins. The clearings and paths are painted by hand. The trees are placed by a rule: about half of the tiles that are all forest floor get an oak or a pine, chosen by a fixed hash of the tile, so they stand in the same places every time. A tree blocks only its trunk. Any of them can be cut down with a wind spell for wood (see [Wood cutting](#wood-cutting)).

`src/game/bag.ts` holds the bag, and `src/game/gather.ts` the gathering rule. A gathering spot is a `Prop` with `use: 'gather'` and a `plant`, a row of `data/plants.ts` saying which item it gives, how many, how many days it takes to grow back and its two sprites. Spots are not solid: the mage walks over them.

**The hotbar** (`src/game/hotbar.ts`) is six slots in the bag (`world.bag.bar`) with one in hand (`world.bag.held`). What the action key (`intent.cast`) does depends on the item in hand, marked on its row of `data/items.ts`: the staff (`hold: 'staff'`) casts, and `readRunes` and `stepMage` do nothing with runes or casts without it (a rune press reports `no-staff`); a defense (`hold: 'place'`) is set down by `stepDefense`; a seed (`hold: 'sow'`) does nothing with the action key and only picks what the interact key sows in [the garden](#the-garden); food or a potion is eaten or drunk through `beginUse`; an empty hand does nothing. `intent.hold` takes a slot in hand and `intent.cycle` steps to the next filled one. The mage starts with the staff in the first slot and in his hand; it cannot be sold. The staff and any defense he owns always have a slot (`tidyBar`, which `stepWorld` runs at the end of every step, also empties a slot whose item has run out and hands him the staff again if that was the one in hand). Food, potions and seeds go on the bar only when the player puts them there from the pack screen (`{ kind: 'bar', item }` puts one on or takes it off). `placeOnBar` puts an item in a chosen slot (`{ kind: 'bar', item, slot }`, what dragging it there in the bag screen asks for). Anything that can be held (the staff, defenses, seeds, food, potions) can go in any slot. An item already on the bar changes places with what was in the slot. A new item takes the slot: food or seeds that were there come off the bar, and the staff or a defense that was there moves to a free slot, refused with `full` when there is none. `bag.held` follows the item in hand, so he keeps holding the same thing. With an item other than the staff in hand the play scene draws the mage's carry sprites instead (`carryIdle` and `carryWalk` in `mage.json`: no staff, both hands up) and the item's icon over his head, resting on the tip of his hat (`drawCarried`, placed by `carryAt`). The dodge step and eating keep their own clips, and with an empty hand he is still drawn with the staff, which is a stand-in. While he floats a piece of furniture he holds nothing and is drawn with his levitate clips instead, whatever is in hand (`levitateIdle` and `levitateWalk`: no staff, both arms held out toward the piece, a pale glow on his hands; see [Moving the furniture](#moving-the-furniture)).

```mermaid
flowchart TD
  key["interact pressed"] --> si["stepInteract<br/>reports interact (use: gather, the prop)"]
  si --> sb["stepGather reads this step's interact events"]
  sb --> ripe{"ripe?<br/>never picked, or day >= pickedDay + regrowDays"}
  ripe -- no --> nothing["nothing happens"]
  ripe -- yes --> count["count: min to max, from world.rng"]
  count --> rack["plus gatherBonus: one more<br/>once the drying rack is built"]
  rack --> mark["areas[area].props[prop].pickedDay = time.day"]
  mark --> spill["spill(): the count lands on the ground<br/>beside the spot, away from the mage (dropped)"]
  spill --> ev["reports gathered (prop, plant, item, count, where)"]
  ev --> pic["PlayScene: the spot draws its picked sprite"]
  spill -. "see Drops" .-> fly["the pieces fly to the mage:<br/>grant(), bag.trip, a pickup note"]
  day["time.day moves on (the day loop)"] -. "makes it ripe again" .-> ripe
```

```mermaid
stateDiagram-v2
  [*] --> ripe
  ripe --> growing: picked (gathered)
  growing --> ripe: regrowDays later
```

- Nothing ticks to grow a spot back. `ripe(world, area, prop)` compares the day it was picked with the calendar, so whatever moves `world.time.day` grows the forest back. The day loop is not in yet, so in play a picked spot stays picked; the dev script's `day <n>` moves the calendar.
- Everything gathered lands on the ground first through `spill()` and reaches the bag only when the pieces fly to the mage (see [Drops](#drops)), which is when `bag.trip` counts it.
- `bag.trip` counts what was gathered since the mage last left the town (`HOME`), for the knockout rule to read when it lands. It is never more than the bag holds: taking items out shrinks it, and a step in the town clears it.
- Six rows today, all placeholders. In the forest: a herb patch (1 or 2 herbs, back in 2 days), a redcap cluster (1 redcap, back in 3 days) and fallen branches (`deadwood`, 1 or 2 firewood, back in 2 days); nine herb patches grow in the clearings, eight redcap clusters under the trees and four lots of fallen branches lie about the forest. On the beach: seashells (`shell-bed`, 1 or 2 Seashells, back in 2 days), a salt crust (`salt-rock`, 1 Moon salt, the store's `salt` used for mana potions, back in 3 days) and driftwood (1 or 2 firewood, back in 2 days); seven shell spots lie along the water's edge, four salt crusts by the rocks and four driftwood higher on the sand. The beach adds no rule of its own: its spots are the same `use: 'gather'` props.

## Drops

`src/game/drops.ts`. Everything taken from the world lands on the ground before it reaches the bag: a monster's drop, a gathering spot's herbs, a garden crop, a felled tree's wood. Each is spilled as a few pieces that pop out, arc through the air and bounce to rest; once one has settled, walking near it makes it fly to the mage, and when it reaches him it goes into the bag. Decided (Wes, 2026-12-16): the pieces fly to the mage when he comes near (no key to press), everything taken from the world drops this way while what a villager, the store, the bench or the order book hands over still goes straight into the bag through `grant()`, and a piece left lying stays until the end of the day (it waits in its area when he leaves and is swept away when a new day starts).

```mermaid
flowchart TD
  take["stepMonsters (a kill's drops), stepGather (gathering),<br/>stepGarden (a harvest), stepTimber (a felling)"] --> spill["spill(world, events, item, count, x, y, from?, delay?):<br/>up to MAX_PIECES pieces into world.drops.list,<br/>the count shared between them (dropped)"]
  spill --> sd["stepDrops, after stepTimber:<br/>only the pieces in the mage's area move"]
  sd --> air["in the air: GRAVITY pulls it down,<br/>it slides along the ground's free tiles"]
  air -- "touches the ground" --> land["drop-landed (bounce 1, 2, ...)<br/>bounces again, or comes to rest<br/>on the nearest free ground (restSpot)"]
  land --> rest["at rest"]
  rest -- "canPull: landed, SETTLE steps out,<br/>mage up and within PULL" --> fly["drop-pulled: flies straight at him,<br/>faster each step, up to his satchel"]
  fly -- "within CATCH" --> catch["grant(): into the bag, bag.trip outside the town,<br/>drop-collected"]
  day["day-started"] -. "sweeps every piece left" .-> sd
```

```mermaid
stateDiagram-v2
  [*] --> waiting: spilled with a delay (t below 0, unseen)
  [*] --> air: spilled
  waiting --> air: its delay is over
  air --> air: a bounce (drop-landed)
  air --> resting: too slow to bounce (drop-landed)
  resting --> flying: settled, mage within PULL (drop-pulled)
  flying --> [*]: reaches him (drop-collected)
  resting --> [*]: a new day
```

- **The World.** `world.drops` is `{ list, next }`: every piece of every area, each a `Drop` with an id (from `next`), its area, item and count, where it is (`x`, `y`) and how high (`h`), its speed (`vx`, `vy`, `vh`), the steps since it popped out (`t`), its bounces and the steps it has been flying. All of it moves only in `stepDrops`, with the World's random numbers, so a save in mid-air plays on the same.
- **Spilling.** `spill` makes up to `MAX_PIECES` (4) pieces and shares the count between them as evenly as it goes (7 herbs are pieces of 1, 2, 2 and 2). They land between `LAND_NEAR` and `LAND_FAR` pixels out. Given `from`, where the one taking it stands, they fan out on the far side of the spot from him, so they land where they can be seen rather than under his feet; a monster's drops spread all round. Given `delay`, they wait that many steps unseen before they pop out (a tree's wood waits for its crown to land, see [Wood cutting](#wood-cutting)).
- **Landing.** A piece in the air falls by `GRAVITY` and moves along the ground one axis at a time, stopping on an axis where it could not stand (`canStand` with `PIECE_FEET`), so it never lands in a wall, a trunk or the water. Each touch of the ground is a bounce (`BOUNCE_UP`, `BOUNCE_ALONG`) until it is too slow (`REST`); then it rests, moved to the nearest free ground if it was spilled inside something (`restSpot`).
- **Flying in.** A resting piece flies once it has landed, has been out `SETTLE` (30) steps, so its landing is seen, and the mage is up and within `PULL` (48 pixels, about a tile and a half). It goes straight at him through anything, starting at `FLY_START` and gaining `FLY_GAIN` a step up to `FLY_MAX`, rising toward `AIM_H` over his feet, and never stops once started. Within `CATCH` of him it is paid through `grant()` and counted in `bag.trip` outside the town (`HOME`), which is where gathering's trip count is kept now.
- **Areas and days.** Only the area the mage is in is stepped, so pieces elsewhere wait where they lay. A `day-started` event clears the whole list.
- **Looks.** `src/scenes/dropView.ts` draws each piece in the mage's area as its item's icon (the kit icon the bag shows) at twice its size (`DROP_SCALE`), standing up as a small card on the HD stage, with a soft round shadow under it while it is not flying. A resting piece hovers a little, out of step with the others (`dropLift`: `HOVER`, `HOVER_MID`, `HOVER_STEPS`). When pieces are caught the play scene's pickup note (`notes.ts`) shows "+N Item" over the mage, adding up pieces of one item caught close together; see [Scenes, overlays and HUD](#scenes-overlays-and-hud).
- **Sounds.** A piece's first touch of the ground plays `drop-land` (a soft low tok); its later bounces are silent. A catch plays `drop-collect` (a swish into a low pop) in place of the item `pickup` chime, and catches close together climb in pitch (`catchRate` in `sound.ts`: up `CATCH_RISE` a catch within `CATCH_RUN` steps of the last, at most `CATCH_TOP` steps up).
- **Tools.** The dev script's `pickup` puts every piece in the mage's area straight into the bag (and the trip), for tests that do not care how it got there. The week bot's `collect()` walks to the pieces lying nearby after a fight, a gathering or a felling, unless a monster is close.

Placeholders, chosen by Claude: `PULL`, `SETTLE`, the speeds, bounces and distances, four pieces at most, the hover, drawing a piece as its bag icon (no art of its own) and both sounds (one take each, not yet listened to by a person).

## Actors and the mage

`src/game/actors.ts`. The mage, villagers and monsters are all an `Actor`: an id, a kind, a team, the data-table row it came from, a position, a facing (8 directions), a state with a step counter, HP, an `invuln` counter, and the feet box it stands on. Spells, collision and drawing treat them alike. Walking and blocking use the feet box, and between the mage and a villager `PERSONAL_SPACE` too (10 pixels more each side and 8 more front and back, in `area.ts`), so he stops short of their drawn bodies instead of walking into them. Someone already that close (a villager walked up, a scene put them there) may still step away. The numbers are placeholders. Spells land on the hurt box, `hurtBox(actor)`: for a monster that is `MONSTER_BODY`, 28 by 24 pixels of ground centred on its feet, about the size of its drawn body and much bigger than its 18 by 8 feet, so a spell that crosses the sprite lands; for everyone else it is the feet. `gapTo(actor, x, y)` is how far a point is from that box, which sprays and rings measure against their radius. The numbers are placeholders. `hurt` and `mend` are the only way HP changes and keep it between zero and the maximum. While an actor's `invuln` is above zero, `landEffect` lands no damage on it; whoever sets the counter counts it down (`stepMage` does for the mage, nothing does yet for anyone else). An actor at zero HP is dead, stops blocking, and is removed from its area at the end of the step.

Villagers are placed at their daytime spots by `villagers.ts`; what they do is in [Villagers and talk](#villagers-and-talk). Monsters are placed on spawn points by `monsters.ts` (see [Monsters](#monsters)).

`src/game/mage.ts` adds the area he is in, a velocity (`vx`, `vy`, map pixels per step), the dodge's rest counter, mana, and the cast in progress.

**Mana comes back by itself.** Each live step `stepMage` calls `regenMana`, which counts the step in `mage.regen` and gives back one point of mana every `MANA_REGEN_STEPS` (30 steps, two points a second), up to a full bar; once the tower has the rune door it is every 22 steps (`regenSteps` in `upgrades.ts`). Steps spent casting count for nothing, a knocked-out mage (zero HP) gets nothing back, and the counter goes back to zero while the bar is full and at the change of day (`endDay`). The rate is a placeholder. Food, potions and sleep fill the bar far quicker.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> walk: direction held
  walk --> idle: released (he slides to a stop)
  idle --> cast: cast pressed and beginCast gives a spell (cast-start)
  walk --> cast: cast pressed and beginCast gives a spell (cast-start)
  idle --> idle: cast pressed and it fizzles (spell-fizzled)
  cast --> cast: direction held, he shuffles and does not turn
  cast --> idle: after the spell's castSteps (cast-end)
  cast --> dodge: dodge pressed and rested (cast-cancelled, dodge-start)
  idle --> dodge: dodge pressed and rested (dodge-start)
  walk --> dodge: dodge pressed and rested (dodge-start)
  dodge --> idle: after DODGE_STEPS
```

The aim lock is not a state: it is `mage.lock`, which holds beside any of these (see below).

**Walking has momentum.** `steer(world, intent, topSpeed, turn)` is the one way the mage walks. Each step it moves his velocity toward the held direction at `topSpeed` (or toward zero when nothing is held) by a fixed amount, in a straight line, then moves him by that velocity. He reaches `WALK_SPEED` (96 px/s) in `ACCEL_STEPS` (6) and slides to a stop in `STOP_STEPS` (7), so starts, stops and turns are eased and a reversal passes through a standstill. A diagonal tops out at the same speed as a straight line. He faces the held direction at once (unless `turn` is false). `state` follows the keys, not the velocity: he is `idle` as soon as the direction is released, while he is still sliding. Anything that should slow his walk calls `steer` with a lower top speed.

```mermaid
flowchart LR
  intent["Intent x, y"] --> target["target velocity<br/>direction x topSpeed, or zero"]
  target --> ease["steer: velocity closes on the target<br/>by at most one step of acceleration"]
  dodge["dodge: velocity = facing x dodgeSpeed(t)"] --> move
  ease --> move["moveMage: moveActor in pieces of 2px or less"]
  move --> hit["an axis that hits something<br/>loses its speed, the other slides on"]
```

**Aim lock.** `mage.lock` is the id of the actor he is locked onto, or null. A lock press (`Intent.lock`) with no lock takes one through `pickLock`: the nearest living actor of the other side within `LOCK_RANGE` (200 px), where one more than 60 degrees off his facing counts as 200 px further away, so the foe in front of him wins over a nearer one behind. A press with a lock lets go. `stepLock` runs at the top of `stepMage` and drops a lock whose target is further than `LOCK_BREAK` (280 px), has left the area or is dead; when the target died, the lock moves straight on to the next foe `pickLock` finds. A knockout drops it too. While a lock holds he faces his target at the start of every step, to the nearest of the eight facings (`dirToward`), whatever he is doing: `steer` no longer turns him, so he backs away and sidesteps still facing it, and through a cast he turns with it. The one exception is a dodge, which keeps its own direction; he faces the target again when it ends. His spells go straight at the target and not just along the facing: see [Spells and the effect pipeline](#spells-and-the-effect-pipeline). The play scene draws a turning gold ring under the target (`drawLock` in `monsterView.ts`, the `lock-on` effect sheet). All the numbers are placeholders. Walking toward the target plays the walk clip; walking any other way (more than about 50 degrees off his facing) plays `guardStep`, a wary shuffle with the staff held ready, in the direction he faces. The play scene picks it in `guardMove`, the way `castMove` picks the cast's two walking clips.

```mermaid
flowchart LR
  press["lock pressed"] --> has{"locked?"}
  has -- "no" --> pick["pickLock: nearest foe within LOCK_RANGE,<br/>the one he faces first"] --> on["mage.lock = id (lock-on)"]
  has -- "yes" --> off["mage.lock = null (lock-off)"]
  on --> each["every step: face the target,<br/>spells aim at it"]
  each --> lost{"too far, gone or dead?"}
  lost -- "dead" --> pick
  lost -- "too far or gone" --> off
```

**The dodge step.** Dodge (Shift) starts a 14-step hop (`DODGE_STEPS`, about 0.23 s) in the held direction, or the way he faces when nothing is held. The direction is locked, and his speed follows `dodgeSpeed(t)`: 400 px/s on the first step, easing in a straight line down to walking speed on the last, a little under two tiles in all. He then comes out at a walk and steers as usual. For the first `DODGE_INVULN` steps (10, 0.17 s) his `invuln` is set, so no damage lands on him. He cannot dodge again until `DODGE_REST` steps (24, 0.4 s) after one ends (`dodgeCd`), which is the only thing that stops a dodge from starting. **A dodge interrupts a cast**: `tryDodge` drops the cast with a `cast-cancelled` event, its spell never goes off, and the scene removes the rune circle. The mana the cast spent as it began stays spent (a placeholder). A cast pressed during a dodge is remembered (`castQueued`) and starts on the step the dodge ends. A fast move is made in pieces of 2px or less, so a dodge stops flush against a wall and cannot skip past anything. With no HP left he does nothing. All the numbers are placeholders picked for feel. The dodge has its own clip (`dodge.png`, 4 frames at 17 fps), which `PlayScene.drawMage` plays once over the dodge, with a trail of two fading copies of the same frame behind him. 

**Casting.** When cast is pressed, `beginCast` in `runes.ts` either returns the spell row the runes make, with its mana already spent, or reports a fizzle and the mage carries on as he was. A cast lasts the spell row's `castSteps`. Spells are aimed by facing, in eight directions: the way he faces when cast is pressed is the way the spell goes, and he cannot turn until it has gone off (under an aim lock he keeps turning to his target and the spell goes at it). A shot gets aim assist on top (see [Spells and the effect pipeline](#spells-and-the-effect-pipeline)). During the cast he walks through `steer` at `CAST_WALK` (0.4) of his walking speed with turning off, so he can back away from something while still casting at it; whatever speed he had when the cast began drops to that at once. Monsters hurt the mage, and at zero HP he is knocked out (see [Hit feel and the knockout](#hit-feel-and-the-knockout)). The sheets are described by `assets/characters/mage/mage.json` and drawn by `PlayScene.drawMage`, which picks one clip per action: `walk` when walking, `guardStep` when he walks any way but toward a foe he is locked onto, `dodge` for the dodge step, on a step of a cast in which he moved, `castWalk` if he moved roughly the way he faces and `castStrafe` (a sidestep) if he moved sideways or backwards, `cast` (the throw) for a spell whose shape is a bolt, `channel` (staff raised, played once and held) for sprays and rings, and `wallCast` (the staff driven into the ground, played once and held) for walls.

## Runes and the grimoire

`src/game/runes.ts`. The mage builds a spell by pressing runes. Decided: there are four runes (fire, water, earth, wind), a spell holds up to two (`MAX_RUNES`), and the order they are pressed in does not matter. How many it holds now is `runeSlots(world)`: one (`START_SLOTS`) until the mage has learned the skill tree's first skill, Twin runes, then two (see Slots below). The runes pressed so far are the combination, `world.spells.combo`, kept in the order pressed, and a shape key pressed with them is `world.spells.shape` (none: the combination's own shape). Cast looks the two up with `spellPressed(world)`, which is `spellFor` (see [the spell grammar](#spells-and-the-effect-pipeline)), and that sorts the runes first.

```mermaid
flowchart TD
  skey["shape key (Intent.shape)"] --> sknown{"shape learned?"}
  sknown -- no --> srefused["shape-refused"]
  sknown -- yes --> sfresh["a new spell if the last was cast<br/>(not with cast in the same step);<br/>set the shape (shape-pressed)"]
  key["rune key (Intent.rune)"] --> known{"rune unlocked?"}
  known -- no --> locked["rune-locked"]
  known -- yes --> full{"combination fills his rune slots,<br/>or already cast?"}
  full -- yes --> fresh["start a new combination"] --> add
  full -- no --> add["add the rune (rune-pressed)"]
  cast["cast pressed (stepMage calls beginCast)"] --> any{"any runes?"}
  any -- no --> f0["spell-fizzled: empty<br/>costs nothing"]
  any -- yes --> row{"spellFor(combo, shape)<br/>finds a row?"}
  row -- no --> f1["spell-fizzled: unknown<br/>lose FIZZLE_MANA, runes cleared"]
  row -- yes --> shp{"its shape learned?"}
  shp -- no --> f3["spell-fizzled: shape<br/>costs nothing"]
  shp -- yes --> mana{"enough mana?"}
  mana -- no --> f2["spell-fizzled: mana<br/>costs nothing, runes kept"]
  mana -- yes --> go["spend the mana, mark the combination cast,<br/>the cast begins (cast-start)"]
  go --> off["the spell goes off (stepSpells)"]
  off --> first{"first time?"}
  first -- yes --> disc["noteCast: into world.spells.known,<br/>spell-discovered, grant XP"]
  disc --> xp["readRunes, next step:<br/>XP reached a rune's unlockXp? grant its flag, rune-unlocked"]
```

- **Shapes.** `intent.shape` (7, 8, 9 and 0 on the keyboard: Bolt, Spray, Ring and Wall) sets the shape the next cast goes in and reports `shape-pressed`; it can come before the runes or after them, and a second shape key changes it. Like a rune it needs the staff in hand, and after a cast it starts a new spell, unless cast is pressed in the same step (a flick of the touch cast button): then it reshapes the runes loaded, so the same runes go again in the new shape. A combination that already fills his rune slots keeps its shape when the next rune starts it over. A shape he has not learned is refused (`shape-refused`) and changes nothing. With no shape pressed, a combination casts in its named spell's own shape, so the old way of casting works as it did.
- **Learning shapes.** Decided (Wes, 2026-12-18, the spell crafting design): the shapes he knows are `world.spells.shapes`. `newGame` starts it at `START_SHAPES` (Bolt and Spray, in `data/spells.ts`); a plain `newWorld` knows all four. `shapeKnown` reads it and `learnShape` adds one and reports `shape-learned` with where it came from. A combination whose own spell is in a shape he has not learned (Steam, Heal, Mist and Sandstorm are rings) fizzles with the reason `shape` and costs nothing; in a learned shape it casts. Old Fen teaches Ring: the first talk once he has `RING_LESSON_HEARTS` (1) hearts, guided story or not, is his `story.ringLesson` pages instead of his own line (`storyTalk` in `story.ts`). The forest's rune stone teaches Wall (`lessons.ts`): it stands in the west glade grown over with brambles (prop stage 0, `rune-stone-overgrown.png`); any fire effect that lands on it burns them off for good (stage 1, `rune-stone.png`, `brambles-burned`), and then interact on it (the touch button says Read) teaches Wall. The hearts and the stone's place are placeholders.
- **Clearing.** `intent.clear` (H, or the touch screen's cross) drops the runes and the shape pressed so far and reports `combo-cleared`. It costs nothing, touches nothing else, and does nothing with nothing pressed.
- **Repeating.** The combination stays loaded after a cast, so pressing cast again repeats the spell. The next rune press starts a new combination, as does a press on one that already fills his rune slots (with one slot, every press starts over).
- **Fizzles.** Decided: a failed spell wastes a small bit of mana. A combination with no row in the spell table costs `FIZZLE_MANA` and clears the runes. Decided: the same rune twice casts an empowered version of that rune's spell, so today every combination has a row and this fizzle cannot happen in play; it is kept for combinations that mean nothing later (`tests/runes.ts` takes a row out to check it). Pressing cast with no runes, or with too little mana, costs nothing.
- **Mana.** A spell's mana is spent as its cast starts: its row's `mana`, less what the Thrift skill takes off (`manaCost` in `skills.ts`; the HUD and the grimoire show the same cost). It comes back by itself, a point every half second while he is not casting (see [Actors and the mage](#actors-and-the-mage)), and food and potions restore it faster ([the store, the alchemy bench and eating](#the-store-the-alchemy-bench-and-eating)).
- **The grimoire.** `world.spells.known` lists the spells the mage has cast, in the order he found them, built spells (`steam:bolt`) as well as named ones. The first cast of a spell reports `spell-discovered` and pays `DISCOVERY_XP` through `grant()`.
- **Hints.** Decided: the player experiments freely, and villagers and requests sometimes hint at a combination. `giveHint(world, events, spellId)` is what they call: it puts the spell in `world.spells.hinted` and reports `spell-hinted`, and the grimoire shows that spell's hint line, the script's `spell.<id>.hint`, until he casts it. Nothing calls it yet but the dev script.
- **Slots.** Decided: a new game starts with all four runes and one rune slot, so only the four plain spells (one rune each) can be cast. The second slot is the skill tree's first skill, Twin runes (`TWIN_RUNES`, see [Levels and the skill tree](#levels-and-the-skill-tree)): `runeSlots` reads the most slots a learned skill gives (`skillSlots`), and from then on two runes combine. Learning it puts "Your staff holds two runes now." on screen. A plain `newWorld` has no story, so it starts with Twin runes, free; `beginStory` (and so `newGame`) takes every skill away. 5 XP per discovery is a placeholder: the four plain spells pay 20, which is level 2.
- **Unlocks.** A rune row may name an `unlock` flag, and is locked until `world.progress.unlocks` holds it. A row with an `unlockXp` is unlocked by `readRunes` when the XP total reaches it, whatever earned the XP. No row has either today; they are kept for runes discovered later.

## Levels and the skill tree

`src/game/progress.ts` counts levels, `src/game/skills.ts` keeps the tree, and `src/game/data/skills.ts` is its table. XP fills a bar. Each full bar is a level, and each level after the first is one skill point, spent on one skill. The tree's first skill is Twin runes, the staff's second rune slot; every other skill needs it. Below it are three branches, Magic, Fighting and Town life, each three skills long, and each skill needs the one above it. Levels with a point each, the three branches and the second slot as the tree's first skill are Claude's picks, put to Wes on cards; the skills, their numbers and the level sizes are placeholders.

```mermaid
flowchart TD
  grant["grant(): XP from a request, a daily job,<br/>a first cast, a defense night"] --> lvl{"levelOf(xp) went up?"}
  lvl -- yes --> up["level-up (level, points)<br/>toast, sound"]
  menu["the grimoire's Skills page<br/>(opens there with points to spend)"] -- "act: learn" --> learn["learn() in skills.ts<br/>via stepTower"]
  learn --> block{"learnBlock"}
  block -- "unknown, done, locked, points" --> no["act-refused"]
  block -- "null" --> yes["spent + 1, the skill added,<br/>more health or mana at once,<br/>skill-learned (skill, points)"]
  yes --> read["each system reads its number:<br/>runeSlots, manaCost, castTime, dodge rest,<br/>spell damage, harvests, wood, request gold"]
```

- **Levels.** `levelOf(xp)` is worked out from the XP total, never stored: 20 XP reaches level 2 (`levelCost`), and each level after costs 10 more than the last. The top level, `MAX_LEVEL`, is one more than the number of skills, so the top level pays for every skill. `levelFill` is how far through the level the bar is (full at the top). `grant()` reports `level-up` when a reward moves the level, once for a reward that crosses several. XP set by hand (the dev script's `xp`) moves the level without the event.
- **Points.** `world.progress.spent` counts points spent; `skillPoints` is the level less one, less those spent, never below zero. `world.progress.skills` lists the skills learned, in order. A skill given free (`giveSkill`: a plain world's Twin runes, the asset lab's test ground) costs no point.
- **Learning.** The `learn` act (`Intent.act`, carried out by `stepTower` like the store's trades) spends a point. `learnBlock` says why not: `unknown`, `done` (learned already), `locked` (the skill above it is not learned) or `points`. A skill's health or mana is added at once, and to the bar as well as its top.
- **What the skills change.** Each system asks `skills.ts` for its own number, so none knows which skill gives it: `runeSlots` (Twin runes), `manaCost` (Thrift, a quarter less), `castTime` (Quick casting, a quarter less) and `skillTimes(world, 'dodgeRest')` (Nimble, half the rest after a dodge) in the mage's step, `skillTimes(world, 'damage')` on the mage's own spells in `landEffect` (Power, a quarter more), `skillMore(world, 'harvest')` and `'logs'` (Green thumb and Woodcraft, one more crop or wood) in the garden and timber, and `skillTimes(world, 'requestGold')` when a request pays (Good neighbour, half again). Sturdy and Deep well add 20 health or mana when learned.
- **The Skills page.** The grimoire is a book with two pages, Spells and Skills, with tabs in its title bar; the Skills tab shows the points waiting, as "Skills (2)". The craft key, a tap on a tab, or left from the tree's left edge turns the page; on the Spells page right turns it too. On the Skills page the arrow keys move round the tree (up from a branch's first skill is the root), and confirm or the Learn button learns the chosen one. Its nodes are the skill icons (`skill_*` in the UI kit, PixelLab images), full for a skill learned, a little faded for one that can be learned now, and faint for the rest; the lines between them are gold under a learned skill. A side panel gives the chosen skill's name and line, and why it cannot be learned; the branches' names are under the tree's columns. At the bottom are the level and the points. The page only asks: what was learned is read back from the World.
- **On the HUD.** The XP bar is a third bar under health and mana, gold (`bar_fill_xp_6`), with the level number where the other bars have an icon. While points wait, "+N" sits by the grimoire's menu button (or its touch button).
- **The bot.** The week bot spends every point at the start of each day, in a fixed order with Twin runes first (`LEARN_ORDER` in `dev/week.ts`). The dev script's `learn <skill>` asks as the page does.

## Villagers and talk

`src/game/villagers.ts`, `src/game/talk.ts` for what they say, and the table `src/game/data/villagers.ts`. A villager is an ordinary actor in its area's list, so spells, collision and drawing need nothing special, plus a record in `world.villagers.byId` for what only villagers have: friendship points, what they have said, where they are on their route, and whether they have died.

Each villager has a route: a list of points from where they stand by day to where they stand in the evening. They walk it in straight legs and walk back the same way, so there is no pathfinding; `tests/villagers.ts` checks that every leg is clear. The clock in `world.time` decides which end they want: home from 6 PM until 6 AM, at work otherwise. The day loop runs that clock, and a hit pause holds it along with everything else.

```mermaid
flowchart TD
  s["stepVillagers, for each villager"] --> d{"actor gone<br/>or at zero HP?"}
  d -- yes --> dead["mark the record dead,<br/>for good"]
  d -- no --> m{"a new day since<br/>the last step?"}
  m -- "yes, and hurt" --> rest["get REST_HP back<br/>(actor-healed, source rest)"]
  m --> g
  rest --> g["goal: home if hurt or it is evening,<br/>else work"]
  g --> seen{"new day, or the mage<br/>is in another area?"}
  seen -- yes --> settle["settle: put them on the goal,<br/>or the nearest route point the mage is not on"]
  seen -- no --> walk["walk: one step along the current leg.<br/>Wait if the mage or a monster is in the way.<br/>Turn round on the leg if the goal changed"]
```

- Villagers walk at half the mage's speed and wait for the mage and for monsters, but pass through each other, so two can never jam a lane.
- A villager who has lost HP is injured: they go home and stay there until they are whole. Each new morning gives back `REST_HP`, and a heal from the mage works at once.
- A villager at zero HP is removed with every other dead actor, and their record is marked dead on the same or the next step. `villagerAlive(world, id)` is what requests should ask.
- Friendship is points, shown as hearts: 100 points a heart, five hearts. `addFriendship` is the only way it changes, and requests should pay through it. Hearts give nothing yet (decided for the MVP).

![Old Fen in the talk box, with two hearts, and a hurt Isolde walking home](media/talk.png)

What the interact key reaches is worked out by `reachOf` (`reach.ts`; `reachTarget` gives the same without where the thing is): the nearest actor, usable prop or garden plot to a point `REACH` (16) pixels in front of the mage, within `REACH_RADIUS` (26) of it, measured to an actor's feet, a prop's blocked ground (or its base point if it blocks none) and a plot's middle. When nothing is in that circle, the nearest such thing within `REACH_AROUND` (30, about a tile) of the mage himself is reached instead, whichever way he faces, so a herb beside or behind him is picked without turning to it first. Anything in front always wins over anything only around him. When the key reaches something that way, `stepInteract` turns him to face it (`dirToward`) before reporting the `interact` event, so he is seen picking it; locked onto a foe, he uses it without turning. The numbers are placeholders.

```mermaid
flowchart LR
  press["Interact pressed"] --> front{"Anything within REACH_RADIUS<br/>of the point REACH ahead?"}
  front -- yes --> near["The nearest one to that point"]
  front -- no --> around{"Anything within REACH_AROUND<br/>of the mage himself?"}
  around -- yes --> turn["The nearest one to him;<br/>he turns to face it"]
  around -- no --> none["Nothing reached"]
  near --> ev["interact event"]
  turn --> ev
```

Talking is a rule, not just a menu. `stepTalk` (`talk.ts`) runs right after `stepInteract`: if the interact key reached a living villager, they turn to face the mage and a `talk` event carries the line. The story comes first: `storyTalk` (`story.ts`) may hand back pages for them to say, and saying them moves the story on. Otherwise the line is their hurt line if injured, a hello the first time, their evening line at home, and otherwise the next of their daytime lines in turn. The lines come from the script (`villager.<id>.hello`, `.day`, `.evening` and `.hurt`, see [The script](#the-script)), and whatever line is said, `stepTalk` puts the town's name in place of `{town}` (`withTown`). The first talk with each villager each day adds `CHAT_POINTS` of friendship. The play scene answers the `talk` event by opening the talk box (see [Scenes, overlays and HUD](#scenes-overlays-and-hud)). Once the villager has been met and is not hurt, `stepTalk` first asks `requestTalk` whether they have something to say about a request of theirs, and that line is said in place of the daytime one.

**Soaked and muddied.** Villagers hold lasting states too, but only Wet and Muddy: no friendly fire, so fire leaves nothing on one and does not steam or bake what they hold (see [Lasting states and reactions](#lasting-states-and-reactions)). The mage's water and earth reach them although they are on his side. A Muddy villager walks at half speed (`speedShare`). Right before `stepVillagers`, `stepRemarks` (`talk.ts`) reads the step's `state-changed` events: a villager just made Wet or Muddy says their line for it (`villager.<id>.wet`, `.muddy` in the script) as a `villager-remark`. Each row's `feels` says how they take each state: one they like adds `CHAT_POINTS` of friendship, once a day (`likedDay`); one they dislike only gets a grumble and costs nothing (decided by Wes, 2026-12-18). Who likes what is Claude's placeholder, from the design: Tobin likes a soaking, Wick likes mud, Maren dislikes getting wet. The play scene shows a remark over the villager's head (`remarks.ts`): cream letters on a dark tab with a tail, typing out two steps a letter in their babble voice (`Babbler`), following them as they walk, for three seconds, then fading; a new one replaces the one they were saying.

Placeholders: the routes and both spots, 30 HP, the walking speed, the 6 PM and 6 AM hours, the heart sizes and the daily chat points, the morning rest amount, and every line of talk (drafts in the script, to be edited).

Every villager has a standing frame for each of the 8 facings and a walk clip in each, so they turn the way they walk, face the mage when spoken to, and face south once they reach their spot. Walking is their only animated action so far; standing is a still frame.

## Requests

`src/game/requests.ts` and the table `src/game/data/requests.ts`. A request is a row: who asks, the day it opens and how many days it stays, whether it is pinned to the board or asked in talk, its goal, and what it pays. Its words come from the script: `worded` gives each row in `ROWS` its title, note, ask, reminder, thanks and spoiled line from the entries `request.<id>.*` (see [The script](#the-script)). The ten rows of `REQUESTS` are the design doc's ten drafts, the requests of the first week. Beside them are seventeen small daily jobs (`DAILIES`, see [Daily jobs](#daily-jobs) below), and `ALL_REQUESTS` is both tables, which is what the rules walk. What changes during play is in `world.requests`.

A goal is built from these kinds, and `any` and `all` nest, so a request can have several solutions:

| Goal | Met when |
| --- | --- |
| `tag` | An effect with that tag from the mage's spell lands on the named prop or actor, `count` times |
| `items` | The mage talks to the villager with that many of the item in the bag; they are taken |
| `defeat` | The named actor dies |
| `push` | The named actor has been pushed that far in total |
| `deed` | Another system called `noteDeed(world, name)`. Placing a defense within 240 pixels of a gate notes `ward-east-gate` or `ward-south-gate` (and the dev command `deed` notes anything) |
| `stage` | A prop of the request's area is in that stage, however it got there (a bramble patch burned away) |
| `quench` | None of the named props is Burning, once the mage has doused or smothered at least one ([lasting states](#lasting-states-and-reactions)). It counts each fire he put out, out of those put out and those still burning, so a fire fanned onto another prop adds to the job |
| `tide` | The named prop of the request's area is still dry when the tide turns; the sea reaching it spoils the request ([The tide](#the-tide)) |
| `any`, `all` | One of its parts is met; all of them are |

```mermaid
stateDiagram-v2
  [*] --> open: its day comes (request-opened)
  open --> open: taken from the board, asked in talk or first progress (request-taken)
  open --> done: goal met (request-done, granted, friendship)
  open --> failed: a spoil effect landed (request-failed spoiled)
  open --> expired: its last day passed (request-failed expired)
  open --> closed: its villager died (request-failed closed)
  done --> [*]
  failed --> [*]
  expired --> [*]
  closed --> [*]
```

```mermaid
flowchart TD
  d["a new day"] --> ex["open requests past their last day expire,<br/>requests whose day has come open:<br/>props go to their opening stage, an obstacle is placed"]
  ex --> tk["intent.take: the board's note is taken<br/>(its spell hint goes in the grimoire)"]
  tk --> ev["this step's events from the mage, in the request's area:<br/>effect-landed, actor-died, actor-pushed"]
  ev --> sp{"a spoil tag landed<br/>on its prop?"}
  sp -- yes --> fail["failed: prop goes to its spoiled stage"]
  sp -- no --> cnt["add to the counts, report request-progress"]
  cnt --> met{"goal met?"}
  met -- yes --> pay["done: grant() pays gold, items and XP,<br/>addFriendship pays hearts,<br/>prop goes to its finished stage, obstacle removed"]
  talk["stepTalk -> requestTalk(villager)"] --> hand["hand in items if the bag holds them,<br/>else thanks or sorry (once), ask (takes it), or remind"]
  hand --> met
```

- `stepRequests` runs after everything it watches, so it reads the step's finished events. Effects count only when the mage's spell landed them and he is in the request's area.
- A request does not have to be taken first: doing what it asks counts anyway and takes it on the way. Taking it is what puts it in the quest log and its spell's hint in the grimoire.
- A prop a request changes lists its other sprites in `stages`, and `world.areas[area].props[id].stage` says which is showing (`propStage`). The lantern lights, Tobin's plots darken (the garden's wet soil), the hearth goes cold and is relit, the forge glows, the cabbages crawl with beetles or burn, the cat moves between the ground and the roof, the inn's washing line hangs wet or scorched and the trough by Tobin's farmhouse stands empty (the last two only for daily jobs).
- A request's `lights` sets props of its area alight as it opens (`lightProp`); when it ends, the states of those props and of its `quench` props are cleared.
- A request can put an `obstacle` actor in the world (the fallen tree on the east road). It is an ordinary actor on the `wild` team, so spells hurt and push it and collision stops at it; it never thinks or moves by itself.
- Requests pay through `grant()` and `addFriendship`, so XP from a request opens the second rune slot like any other XP.
- `villagerMark(world, id)` says what to draw over a villager: something to ask, thanks to give, or items the mage can hand in.

![The request board on day 2 with one note taken](media/requests.png)

On screen: using the board in the square opens the request board (`overlays/requests.ts`), where confirm or a second tap takes the picked note. R opens the quest log, which lists the story's goal, what he has taken with the ways to do it and its progress, and what has ended; one quest at a time shows in the quest tracker under the clock (see [The quest tracker and the quest log](#the-quest-tracker-and-the-quest-log)). A mark floats over the board and over a villager with something to say.

Old Fen's request to ward the gates is finished by placing a defense near each gate (see [The defense night](#the-defense-night)). The fish and thorns some requests want can be bought at the store, and thorns also drop from Bramble Imps.

### Daily jobs

Decided by Wes (2026-12-14): besides the week's requests, the villagers post small jobs fresh each morning, some pinned to the board and some asked for by talking, of three kinds (fetching something, hunting in the forest, and a chore done with a spell on something in the town), and they pay gold and a little friendship. A daily job is an ordinary request row with `daily` set, an id that starts `daily-`, no day of its own (`day` 0) and one day open (`openDays` 1), so taking it, counting, paying, talk and the screens are the same as for any request. Its words are the script's entries `request.daily-<id>.*`.

There are seventeen, in `DAILY_ROWS` in `data/requests.ts`:

| Kind | Jobs |
| --- | --- |
| Fetching (handed over by talking to the villager) | Maren's herbs, Isolde's firewood, Fen's redcaps and Isolde's ore on the board; Wick's fish asked in talk |
| Hunting (beaten in the forest) | Fen's two Bramble Imps, Tobin's two Caplings and Fen's Lantern Shade, all on the board |
| Chores (a spell on a town prop), all asked in talk | Tobin's plots watered, Maren's hearth lit (or two firewood handed over), Isolde's forge heated twice, Wick's lantern lit, Maren's washing dried with wind (fire scorches it and spoils the job), Tobin's trough filled with water |
| Chores made for lasting states | Tobin's hay fire put out, asked in talk: the job opens with two of his three bales Burning (`lights`), fed so they never burn out, and asks for every fire out (`quench`); wind fans it onto the third bale. Fen's brambles cleared from the forest path, on the board: the four patches go back to stage 0 as it opens and each must reach stage 1 (`stage`), which a patch does when its fire burns out; wind on a burning patch spreads the fire to the next |
| A chore for the tide | Isolde's nets kept dry, asked in talk: the nets lie on the beach's net flat (stage 1 while the job is open) and the evening tide comes up the creek to it; the job is done when the tide turns with them dry (`tide`), and fails if the sea reaches them, leaving them tangled (stage 2, `nets-tangled.png`). An Earth Wall across the creek's neck does it. Offered only once the mage knows the Wall shape |

A chore that reuses a prop a week's request also changes names that request in `waitsFor` (`tobin-plots`, `maren-hearth`, `isolde-forge`, `wick-lantern`) and is not asked until that request has opened and ended. The washing line and the trough are props of their own (`washing` in the gap west of the inn, `trough` east of Tobin's farmhouse), so their jobs need no wait: while the job is open the washing is at stage 1, wet, and the trough at stage 1, empty, and the spell puts them back to stage 0. Fire on the wet washing spoils the job and leaves it at stage 2, scorched (`washing-scorched.png`).

`world.requests.dailyJobs` says whether a world has daily jobs. `newGame` sets it; a plain `newWorld` has none, like the story, so tests and dev scripts get only the week's requests unless they ask. Each morning `newDay` first runs out yesterday's jobs: one the mage took and did not finish fails as `expired` like any request, and one nobody took comes off with no event at all. Then, from day 2 (`DAILY.from`), `openDailies` opens two:

```mermaid
flowchart TD
  m["a new day (newDay)"] --> out["yesterday's daily jobs run out:<br/>taken and not done: request-failed expired<br/>never taken: expired, nothing reported"]
  out --> on{"world.requests.dailyJobs<br/>and day 2 or later?"}
  on -- no --> stop["no daily jobs today"]
  on -- yes --> fits["dailyFits for each of DAILIES:<br/>its villager is alive, it was not yesterday's,<br/>the week request it waitsFor has ended,<br/>and the mage knows a rune for its spell (castable)"]
  fits --> board["pick one board job<br/>with the world's rng"]
  board --> talk["pick one talk job from another villager,<br/>or from the same one if no other fits"]
  talk --> opened["both open: request-opened,<br/>props go to their opening stage"]
```

A job pays 8 to 15 gold, `DAILY.xp` (3) XP and `DAILY.hearts` (a quarter of a heart, 25 friendship points). `rewardLine` in `scenes/requestText.ts` words a part of a heart as the villager liking you a little more, where a whole heart or more is counted. On screen a daily job is a note on the board or a mark over its villager like any request, and the log lists it while it is taken and open; once it has ended the log lists it with the week's requests, newest first, unless he never took it (`logEntries` in `overlays/requests.ts`).

Placeholders, all Claude's picks: which seventeen jobs there are and who asks for each, every number (the gold, the XP, the quarter heart, what each asks for and how many), one job from the board and one by talk each morning, the start on day 2, and where the washing line and the trough stand.

Placeholders of the week's requests: every line, title, day, reward and count, where each prop stands, the cat's name, and the R key.

## The store, the alchemy bench and eating

`src/game/store.ts`, `alchemy.ts`, `consume.ts` and `tower.ts`, with the tables `data/items.ts`, `data/recipes.ts` and `data/repairs.ts`. This is the loop that turns what the mage gathers into gold, and gold and gathered things into potions: sell at the store, buy food and the ingredients that do not grow, mend the bench, brew, and eat or drink to get health and mana back. Mana also comes back by itself, slowly (see [Actors and the mage](#actors-and-the-mage)).

```mermaid
flowchart LR
  forest["Gathering<br/>herb, redcap"] --> bag["world.bag"]
  garden["The garden<br/>herb, redcap"] --> bag
  bag -- "sell" --> gold["world.progress.gold"]
  gold -- "buy: honey, moon salt,<br/>bread, berry pie, seeds,<br/>firewood, thorns, fish, hot stew" --> bag
  gold -- "40 gold, 3 herbs, 2 redcaps" --> repair["repair the bench<br/>unlock flag: brewing"]
  bag --> repair
  repair --> brew["brew a recipe<br/>ingredients leave the bag,<br/>ready 3 game hours later"]
  bag --> brew
  brew -- "collect" --> bag
  bag -- "eat or drink:<br/>bag screen, Z, X" --> use["0.6 s, then the item's effects<br/>land on the mage (landEffect)"]
  use --> bars["HP and mana"]
```

Every one of these is asked for, never done, by the screen: a menu puts an `Act` on the step's `Intent` and `stepTower` checks it against the World. Each rule checks for itself that the mage is standing at the right prop (`nearUse`: within reach of a prop whose `use` is `store` or `bench`), so an act sent from anywhere else is refused with `far`. A refusal is an `act-refused` event with its reason and changes nothing.

The store (`store.ts`) is a stall on the north-east corner of the town square, with the coin sign beside it and no keeper yet. It is open from 6 AM to 6 PM. `buy` takes one of an item with a buy price for that much gold; `sell` takes one of anything in the bag and pays its sell price through `grant()`. Every sell price is below the buy price.

The bench (`alchemy.ts`) stands in the tower room, broken. `repair` takes the row's gold and items and grants its unlock flag. `startBrew` takes a recipe's ingredients and writes down the game minute it will be ready (half the recipe's time, rounded up, once the tower has the copper still: `brewTime` in `upgrades.ts`). One brew runs at a time. Time is `gameMinutes(world)`: the day and the minute of the day as one number, so a brew runs across midnight and is simply ready if the mage comes back days later. `stepBrew` reports `brew-ready` once when that minute comes, and pressing interact at the bench then hands over the potion (`collectBrew`). The clock does not run yet, so today a brew only finishes when a test or the dev script moves the time.

```mermaid
stateDiagram-v2
  [*] --> broken
  broken --> empty: repair (gold and items)
  empty --> brewing: brew (ingredients)
  brewing --> ready: gameMinutes reaches readyAt
  ready --> empty: interact at the bench (the potion goes in the bag)
```

Eating and drinking (`consume.ts`) is a mage state, `use`, like a cast: `beginUse` starts it from standing or walking, he ambles at 40% of walk speed for 36 steps, and only then (`finishUse`) is the item taken from the bag and its effects landed on him through `landEffect`, which is where `mana` on an effect restores mana. It is refused when he has none, when it would restore nothing (`full`), and while he casts, dodges or is down (`busy`). A dodge breaks it off and the item is kept; a hit pause holds it like everything else; a knockout drops it. The two quick slots (`world.tower.quick`) hold item ids, fill themselves with the first food or potion he picks up, keep their item when he runs out, and are set from the bag screen (an item dragged onto one, or the quick item key pressed on it).

The screens: `overlays/store.ts` has a Buy and a Sell list with the chosen item's line and what it restores beside it, and trades one at a time. `overlays/bench.ts` shows the repair and what it costs against what he has, then the recipes with their ingredients, then the brew's progress. `scenes/towerView.ts` picks the bench's sprite (broken or mended), and its `brewFx` holds the toon bubbles or glint over its cauldron (see [Spell effects](#spell-effects)). The same file draws the rest of how the room looks beyond its props: `drawOnProp`, which the play scene (and the dev build's `drawAreaMap`) calls right after drawing each prop, draws the windows over the `room` prop; on the HD stage they stand as a card of their own just in front of it. The fire in the fireplace is a held toon effect (`hearth-fire`, placed by `propFx.ts`). The room's light is the stage's (see [Rooms on the stage](#rooms-on-the-stage)). The mage's `consume` clip plays once over the 36 steps, for food and potions alike; crumbs, hearts or drops (`worldFx.ts`) show which it was.

Stand-ins: the stall and having no keeper, the room's layout, every price, both recipes and their three hours, the repair's cost, the store's hours, the 0.6 seconds and the amble, and one shared clip for eating and drinking.

## Moving the furniture

`src/game/furniture.ts`, drawn by `src/scenes/furnitureView.ts`. The player can move and turn the furniture of the tower's room: the rug, the armchair, the plant, the bookshelf (`shelf`), the alchemy bench, the bed and the tea table. Everything but the walls and what is built into them moves; the fireplace, the windows and the doormat stay where they are. The mage moves a piece by floating it with a spell, during play: he lifts the piece in front of him, it hangs in the air ahead of him as he walks, and he sets it down on the square of floor before him. Pieces line up on a fine grid that matches the room. Wes decided those three things (the floating spell, that everything but the wall moves, and the grid); the reasons a spot is refused and the numbers below are Claude's picks.

```mermaid
flowchart TD
  rest["Nothing in the air"] -- "interact at a piece whose use is arrange,<br/>or aim lock at any piece in reach<br/>(liftablePiece)" --> lifted["world.tower.held = { prop, face }<br/>furniture-lifted"]
  lifted --> air["In the air: carryIntent leaves him only walking<br/>areaIn leaves the piece out of the room<br/>floating(world): the grid square in front of him"]
  air -- "walk" --> air
  air -- "cast or aim lock: turnsOf" --> turned{"more than one way<br/>to face?"}
  turned -- "yes: furniture-turned" --> air
  turned -- "no:<br/>act-refused locked" --> air
  air -- "interact: placeRefusal<br/>wayOpen: a pixel flood from the mage" --> down{"may it stand there?"}
  down -- "spot or way: act-refused" --> air
  down -- "yes: world.tower.layout replaced<br/>by a new object, furniture-moved" --> rest
  air -- "dodge" --> back{"is he standing where it stood?"}
  back -- "yes: act-refused spot" --> air
  back -- "no: furniture-returned" --> rest
  air -- "he leaves the room, is knocked out<br/>or the day ends: letGo, nothing said" --> rest
  rest --> areaIn["areaIn(world, id)<br/>one derived Area kept per layout object"]
  areaIn --> here["areaHere, nearUse, nearBed, useHint, endDay"]
  here --> uses["walking, reach and the interact key,<br/>spells, drawing, ground shadows"]
```

- **The layout in the World.** An `Area` is fixed data, so where a moved piece now stands is kept in `world.tower.layout`: a record by prop id of a `Spot`, the piece's base point in map pixels and its `face` once it is turned away from south. A piece that is not in it stands where `areas/tower.ts` puts it. `areaIn(world, id)` (`here.ts`) lays the layout over the room's props, each moved piece put on its spot and turned through `faced`, and leaves out the piece in the air; for any other area, or a room where nothing has moved and nothing floats, it gives back the fixed area itself. `areaHere`, `nearUse`, `nearBed`, `useHint` and the change of day (where he wakes, and the free spot near it) all go through `areaIn`, so walking, reach, the interact key, spells, drawing and the ground shadows see each piece where it stands now. `areaIn` builds the moved room once per layout object and keeps it (a `WeakMap`), which is why a move, a lift and a putting back each replace `world.tower.layout` with a new object and never write into the old one. The layout is plain JSON and saves with the World. A save from before it gets an empty layout when the missing field is filled in, so `WORLD_VERSION` did not change.
- **What moves.** `piece()` in `areas/tower.ts` marks a prop `movable`, and gives one that has no `use` the use `arrange` (`ARRANGE_USE`). The bed and the bench keep their own use. `furniture(world)` lists the movable pieces where they stand now.
- **The piece in the air.** `world.tower.held` is the piece floating in front of the mage and the way it is turned (`{ prop, face }`), or null; it is plain JSON and saves with the World like the layout. Where the piece stood stays in the layout until it is set down. While it is held, `areaIn` leaves it out of the room altogether, so he can walk where it stood and nothing bumps into it. `floating(world)` gives it as a prop where it would land now: its square of floor begins `AHEAD` (6) pixels past his feet the way he faces and is centred on him the other way, brought onto the grid by `settle`, with a lean that takes the grid line on the far side so the piece stays clear of him.
- **The spell's keys.** `stepWorld` keeps the intent as the player asked it, and while a piece is in the air hands every other system `carryIntent(world, asked)`: the same walk, with cast, dodge, aim lock, the rune keys and clearing them, interact, the quick slots, the hotbar's keys, sleep and taking a request all turned off, so he only walks. Acts a menu or the dev script asks for still pass. `stepTower` calls `stepFurniture(world, asked, events)` first, with the intent as asked. With nothing in the air, an `interact` event at a piece whose use is `arrange` lifts that piece, and the aim-lock key lifts any piece the interact key reaches (`liftablePiece`: he must be in the room, alive and standing or walking), which is how the bed and the bench, which answer interact themselves, are lifted. Lifting reports `furniture-lifted`. With a piece in the air, interact sets it down, cast or aim lock turns it and dodge sends it back.
- **Setting it down.** Interact asks `placeRefusal` about the spot `floating` gives. A refused spot reports `act-refused` with act `move` and reason `spot` or `way`, and the piece stays in the air. An allowed one writes the new layout, clears `held` and reports `furniture-moved` with the prop, the spot and the facing. A spot facing south is kept without `face`.
- **Sending it back.** Dodge clears `held`, so the piece stands where it stood before it was lifted, and reports `furniture-returned`. While the mage stands on that spot it is refused with `spot` and stays in the air.
- **What ends the spell.** `letGo(world)` puts the piece in the air back where it stood, with no event: `stepFurniture` calls it once he is out of the room or knocked out, and `endDay` in `time.ts` calls it when the day ends. `tidyFurniture` clears it too.
- **The grid.** `GRID` is 16 pixels, half a tile. Its lines start at the room's top-left corner (`ROOM.x0`, `ROOM.y0`). `settle(world, id, x, y, face, lean)` puts the top-left corner of a piece's square of floor (`groundOf`) on the nearest crossing and clamps it to the walls, so the piece is wholly on the floor (`ROOM`) and a piece pushed at a wall stops flush against it. The floor is exactly 14 squares wide, so both side walls lie on grid lines; it is 12.5 squares deep, so the bottom wall does not, and a piece reaches it only through the clamp. A piece whose ground is not a whole number of squares wide or deep has its corner on a crossing unless it was stopped against the right or bottom wall.
- **Where a piece may stand.** `placeRefusal(world, id, spot)` says why the piece cannot stand there, or null: `unknown` for something that is not movable furniture; `spot` when its ground runs off the floor, overlaps the solid box of another piece or of something built in (the fireplace, the unseen edges), or overlaps the mage's feet; `way` when it would shut him off. A piece's ground (`groundOf`) is its `solid` box, or for the rug, which lies flat and blocks nothing, the whole of its picture. So the rug may go under furniture and be stood on, and only has to stay on the floor and clear of what is built into the room.
- **The way stays open.** `wayOpen` floods the room pixel by pixel, with the piece at its new spot, from where the mage stands (from the room's start when he is not in it) over every point his feet can be centred on. A spot is allowed only if the flood reaches the door's exit, comes within 20 pixels (`NEAR`, the interact key's reach) of the bed and of the bench, and reaches every free pixel of floor, so no corner is walled off: he wakes on the free ground nearest the middle of the room, wherever that is. Because it works pixel by pixel, the answer does not depend on where exactly he stands.
- **Turning.** A held piece's `face` turns it through `faced` (see [Areas](#areas)), with that facing's picture and blocked ground, so a turned piece may fit where it did not before, or not fit where it did. Each turn steps to the next facing, clockwise, and reports `furniture-turned`. `turnsOf(world, prop)` lists the ways it can face, all four for every piece today; a piece with one facing would be refused with `locked`. The bench turns mended or not: unmended, `benchSprite` in `towerView.ts` shows `props/bench-broken.png` or `bench-broken-e.png`, `-n.png` or `-w.png` for the way it faces.
- **The `move` and `tidy` acts.** The dev script and the tests still move pieces straight to a spot with the `move` act (`moveFurniture`): the spot is brought onto the grid with `settle` and checked with `placeRefusal`. It is refused with `far` outside the room, `busy` while a piece floats, `unknown` for a prop that is not movable or a facing it has no art for, `locked` for turning the bench before it is mended, and otherwise with whatever `placeRefusal` says. `tidyFurniture` carries out the `tidy` act: it empties the layout, drops whatever is in the air and reports `furniture-tidied`. It is refused with `far` outside the room, and with `spot` while the mage stands where a piece belongs. No key or menu asks for either act in play.
- **Loading a save.** `roomFault(world)` says what is wrong with the room as laid out, or null: a piece off the floor or on another, the mage inside one, or the door, the bed or the bench shut off. A move never leaves the room so. A save from a build whose room was different can, and `loadSave` then gives it an empty layout, the room as it first was.

**Drawing it.** Nothing pauses: the spell happens in play, with the HUD up. `propsHere()` in `play.ts` adds the piece in the air, as `floating` gives it, to the area's props, so it sorts by the ground line of the square it would land on and casts its shadow there; it is drawn raised by `floatLift(world)` in `furnitureView.ts`, which rises 7 pixels over 10 steps after a lift and then bobs a pixel. `drawBench` reads the same props, raised the same way, so the cauldron's bubbles or glint follow a bench in the air or turned (`CAULDRON_TURNED` in `towerView.ts` gives the cauldron's place on each turned picture), and `benchSprite` takes the bench prop, so a mended bench shows its turned picture. Straight after the room's own prop (`ROOM_PROP`), so under everything standing in the room, `drawFloatFloor` draws on the floor the grid's faint lines and brighter crossings and the square of floor the piece would take, pale where `placeRefusal` allows it and red where it does not (asked once per square, not once per frame). On a keyboard `drawFloatHints` writes the keys down the left side, under the purse: set down, turn (only for a piece that can turn now) and put back with a piece in the air, or the key that lifts the piece in reach. On a touch screen the buttons name themselves (see [Input](#input)). The mage has his own clips while a piece floats, `levitateIdle` and `levitateWalk` in `mage.json`, drawn by `characterView.ts` (see the hotbar under [The forest, the bag and gathering](#the-forest-the-bag-and-gathering)).

Sounds: `soundsForEvents` plays `furniture-lift` for `furniture-lifted` and `furniture-set` for `furniture-moved`, `furniture-returned` and `furniture-tidied`. Turning a piece makes no sound (Wes's call). A refused spot plays `refuse`. The dev script has `move <prop> <x> <y> [face]` and `tidy`, and drives the spell itself with `interact`, `lock`, `cast` and `dodge` (see [Verification tools](#verification-tools)).

Stand-ins, Claude's picks: the reasons a spot is refused, the 16-pixel grid's size, the 6 pixels ahead, the 20 pixels of reach, the lift and bob, the grid's and the square's look, the key hints' words, the levitate clips (one take), and the two sounds, which nobody has listened to yet.

## The garden

`src/game/garden.ts`, with the table `data/crops.ts` and the seed rows of `data/items.ts`. The mage grows herbs and redcaps for the alchemy bench on the tower's hill, and his spells do the farm work: an earth spell makes the plots, a water spell waters them. Decided (Wes, 2026-12-14): plots are made with earth spells on any open grass by the tower, a crop needs watering with a water spell every day to grow, and the garden grows herbs and redcaps from seeds sold at the store. What changes during play is `world.garden`: the plots made so far, by `area:tx,ty`, and the day they were last brought up to.

```mermaid
flowchart TD
  sg["stepGarden<br/>after stepGather, before stepRequests"] --> morning{"world.time.day<br/>past garden.day?"}
  morning -- "yes" --> grow["each crop watered the day before grows a day,<br/>never past ripe; every plot dries"]
  morning -- "no" --> ev["this step's events"]
  grow --> ev
  ev --> sc["spell-cast with at:<br/>the tiles under its circle"]
  sc -- "carries earth, open grass, no plot there" --> made["an empty plot (plot-made),<br/>or plot-refused full at MAX_PLOTS"]
  sc -- "carries water, a dry plot" --> wet["watered today (plot-watered)"]
  sc -- "carries earth, a watered crop not ripe,<br/>not fed today" --> fed["grows a day now (plot-fed)"]
  ev --> it["interact reached a plot"]
  it --> use{"plotUse"}
  use -- "sow" --> sown["one seed leaves the bag (sown)"]
  use -- "harvest" --> cut["spill(): the crop's item, min to max,<br/>lands by the plot, which is empty again (harvested)"]
  use -- "seeds, dry or growing" --> ref["plot-refused: a line at the top of the screen"]
```

```mermaid
stateDiagram-v2
  [*] --> empty: an earth spell on open grass (plot-made)
  empty --> growing: interact with a seed in the bag (sown)
  growing --> growing: a morning after a watered day, a day grown
  growing --> growing: earth on it while watered, a day grown (once a day)
  growing --> ripe: its row's growDays watered days
  ripe --> empty: interact (harvested)
```

- **Where a plot can go.** `canPlot(area, tx, ty)`: the area is in `GARDEN_AREAS` (only the hill), all four corners of the tile are grass, no prop stands on it or blocks any of it, and no exit crosses it. A plot is ground, not a prop: it blocks nothing, and once made it stays (there is no way to clear one). At most `MAX_PLOTS` (12) exist at once.
- **Spells on the ground.** `stepGarden` reads the `spell-cast` events of the step (see [Spells and the effect pipeline](#spells-and-the-effect-pipeline)), so the garden needs nothing from the spell code but `at`, which only sprays and rings carry. The tiles a spell covers are the one under the middle of its circle and every tile whose middle is inside it, so a wide spell (Overgrowth, Downpour) reaches several. Any of these spells with an `earth` effect makes plots (Sprout, Overgrowth, Sandstorm) and any with a `water` effect waters (Sprinkle, Downpour, Steam, Mist). A bolt does nothing here. Watering twice in a day changes nothing.
- **Sowing.** `reachTarget` reaches a plot by its middle, like a prop, and the interact event carries a `tile` target with the use `plot`. At an empty plot the seed sown is the one in his hand if he holds one, otherwise the first kind in the crop table he carries (`seedToSow`). Seeds are items with `hold: 'sow'`; the action key does nothing with one. A seed goes on the hotbar from the pack screen, dragged onto a slot like food (`placeOnBar`, or `toggleBar` by key; `tidyBar` empties the slot again when the seeds run out).
- **Growing.** Nothing ticks. Like a gathering spot, the garden compares `garden.day` with the calendar, so whatever moves `world.time.day` grows it. However many days go by at once, a crop grows at most one day, for the day before. A dry day is a day it stands still; nothing dies.
- **Water and earth together** (the spell crafting design's crops, 2026-12-18). An earth spell that lands on a sown plot already watered today grows it a day there and then (`plot-fed`, with the `crop-grow` burst and sound), on top of the morning's growth, at most once a day for each plot (`Plot.fed` holds the day) and never past ripe. A dry plot or an empty one is not fed. No named spell carries both water and earth (water and earth make Heal), so it takes a water spell and then an earth one.
- **Harvesting.** At a ripe crop the interact key spills `min` to `max` of its item (from `world.rng`) on the ground beside the plot, away from the mage, and empties the plot for the next seed. The pieces fly to him as for gathering (see [Drops](#drops)).
- **The use hint.** `useHint` says `sow` or `harvest` at a plot where the key would do that, and the touch screen's big button reads Sow or Pick. Where the key would do nothing it gives no hint, and a press reports `plot-refused`; `toasts.ts` shows the script's `garden.seeds`, `garden.dry` or `garden.growing` (and `garden.full` for an earth spell with no room left).

How it looks is `src/scenes/gardenView.ts`, which reads the World and holds no state. `drawPlots` lays each plot's soil on the HD stage's `lit` sheet, on the ground and under the shadows: a cell of `props/plot-soil.png`, or of `plot-soil-wet.png` while it is watered today. Each sheet holds sixteen 32px cells, one for each way a tile's neighbours can be soil too: `soilJoins` (in `game/garden.ts`) gives the cell, adding 1, 2, 4 and 8 for soil to the north, east, south and west. A side with soil beside it runs to the cell's edge, so plots side by side make one bed; an open side has a ragged lip and stray crumbs, and corners between two open sides are rounded. It lays Tobin's six plots in town the same way: they are props of `areas/town.ts` (two rows of three on the tile grid, with the path between them where he stands), so a request can water them, but their sprites are this same soil, whose shape is `ground` (see [Shapes and models](#shapes-and-models)), so they look exactly like the mage's own. Each has a prop of turnips on it (`plants/turnips.png`, a card), placed where a crop stands on a garden plot. `cropProps` turns what grows on each plot into a prop of its own (32 by 32, standing a little below the plot's middle), the crop row's picture for the days it has grown: the sown mound of its seed (`plants/herb-sown.png`, a mound of tilled earth with a two-leaf sprout, or `plants/shroom-sown.png`, a mound flecked with red spores), then the gathering spots' own pictures, with young redcaps between for the redcap. They stand on the stage with the other props, so the mage walks behind a crop and it throws a shadow; the sown mounds stand too (their shape is `card`), a wide mound of earth across most of the plot. No crop shares a picture with another. Sowing a seed plays `sow` and harvesting a crop plays `gather` (the pieces then play their own landing and catching sounds). Making a plot and watering one have no sound of their own beyond the spell's.

Placeholders, chosen by Claude: the twelve plots, only the hill taking plots, the days (herbs 2, redcaps 3), the yields (2 or 3 herbs, 2 redcaps), the seed prices (3 and 4 gold, selling for 1 and 2), having no way to clear a plot, the mage having no sowing or harvesting clip (no clip plays for either), the soil, the sown mounds, the young redcaps and the seed icons, and the four lines.

## Wood cutting

`src/game/timber.ts`, with the table `data/trees.ts` and the `cut` field of an effect. The wind does the axe work: a wind spell bites into a tree in the forest, and a tree cut through falls, gives Wood and leaves a stump that grows back. Decided (Wes, 2026-12-14): any tree in the forest can be cut and the trees of the town and the hill stay standing, the plain wind spell (Gust) takes three casts and the doubled one (Gale) takes one, and a felled tree gives a new item, Wood, which the Root barrier is now built of (in place of Firewood). Nothing new is added to the World: a tree keeps its state in the per-prop record every area already has, `world.areas[area].props[id]`, as `cuts` (the cuts in a standing tree) or `felledDay` (the day it came down), so saves did not change version.

```mermaid
flowchart TD
  st["stepTimber<br/>after stepGarden, before stepRequests"] --> here{"the mage's area<br/>in TIMBER_AREAS (the forest)?"}
  here -- "no" --> none["nothing: the town's and the hill's trees stand"]
  here -- "yes" --> ev["this step's effect-landed events<br/>on a prop, with a cut"]
  ev --> tree{"a prop with a tree,<br/>standing (not felled)?"}
  tree -- "no" --> skip["nothing"]
  tree -- "yes" --> add["cuts = cutsIn + the effect's cut,<br/>at most the row's toughness"]
  add -- "below toughness" --> cut["props[id].cuts = cuts<br/>tree-cut (cuts, of, away, pause)"]
  add -- "reaches toughness" --> fell["props[id].felledDay = time.day<br/>spill(): min to max wood, from world.rng,<br/>where the crown lands, after FALL_STEPS<br/>tree-felled (item, count, away, pause)"]
  cut -- "the mage cut it" --> p1["pauseFor(world, CUT_TIER)<br/>a solid hit's pause"]
  fell -- "the mage cut it" --> p2["pauseFor(world, FELL_TIER)<br/>a big hit's pause"]
```

```mermaid
stateDiagram-v2
  [*] --> whole
  whole --> cut: a wind effect lands, cuts below toughness (tree-cut)
  cut --> cut: another cut, still below toughness (tree-cut)
  whole --> stump: cuts reach toughness at once, Gale (tree-felled)
  cut --> stump: cuts reach toughness (tree-felled)
  stump --> whole: regrowDays later
```

- **What is a tree.** A `Prop` with a `tree`, a row id of `data/trees.ts`. Every oak and pine in the town, on the hill and in the forest carries one, but `cuttable(area, prop)` is true only where the area is in `TIMBER_AREAS`, which is only the forest. Elsewhere the wind lands on a tree and nothing happens.
- **Cutting.** `stepTimber` reads the step's `effect-landed` events on props, the same as everything else that reacts to a spell, so a bolt, a spray or a ring that carries a cut all work, and a wide one cuts every tree it covers. An effect's `cut` is how deep it bites: in `data/spells.ts` every spell with a wind effect carries one (Gust 1, Gale 3, and Flame Gust, Mist and Sandstorm 1 each), and no other effect does. It reads only the events reported before it runs, since the felling adds to the same list.
- **Felling.** Once the cuts reach the row's `toughness` the tree falls. Its wood is spilled where the crown hits the ground: `FALL_SPILL` (46) pixels out the way it falls, held back `FALL_STEPS` (35) steps, the moment the fall clip's crown lands (frame `CRASH_FRAME` of `timberView.ts`, which `tests/timber.ts` checks against). Like everything taken from the world it reaches the bag, and `bag.trip`, when the mage collects it (see [Drops](#drops)). The stump blocks the same ground the trunk did, so walking does not change. A stump takes no cuts and gives nothing more.
- **Which way it falls.** Away from whoever cut it: east (`away` 1) when they stand to its west or dead in line, west (-1) otherwise. Both events carry it, and the scene leans, shakes and drops the tree that way.
- **Growing back.** Nothing ticks. Like a gathering spot, `felled(world, area, prop)` compares `felledDay` with the calendar, and the tree stands whole again once the row's `regrowDays` have passed. `standsOn` gives that day, and `cutsIn` the cuts in a standing tree (0 for one that is whole, down or grown back).
- **A blow, not a chore.** A cut the mage makes lands like a hit in a fight: `pauseFor(world, tier)` in `hitFeel.ts` starts the hit pause for a blow that is not on an actor, by the same rule as a hit (not again within the gap after the last pause), at `CUT_TIER` (1, a solid hit) for a cut and `FELL_TIER` (2, a big one) for the felling stroke. See [Hit feel and the knockout](#hit-feel-and-the-knockout).
- **The bot.** The week bot's `chop` in `src/dev/week.ts` cuts trees by the forest path with Gust on days 5 and 6 for the wood its barriers cost.

How it looks is `src/scenes/timberView.ts` (`TimberView`), and the blow itself is hit feel's. A whole tree is its prop's own picture; `drawProp` in `play.ts` hands every prop to `TimberView.draw` first, which draws a tree that is not standing whole and says so: the cut stills (`cut1`, `cut2`) for a tree with one or two cuts, the shake (`shake1`, `shake2`) as a cut lands, the `fall` clip, then its last frame blinking out over `FADE_STEPS` (30 steps) over the stump, and the stump while it grows back. The art faces a tree that falls east and is mirrored about the tree's foot for one that falls west. `drawProp` is used for the world, the ground shadows and the dev area map, so all three show the same tree. A cut plays the toon bursts `wood-chips` at the cut and `leaf-burst` from the crown; the felling stroke plays the chips; on the fall's crash frame the crown hits the ground with a leaf burst and a `hit-ring` where it lands, and the play scene kicks the screen (`HitFeelView.thud`) and plays `tree-crash`. Which clip a tree is playing is kept in the view, not the World: it is looks only, is not saved, and is cleared on `area-changed`. `hitFeelView.ts` answers `tree-cut` and `tree-felled` as it does a hit: the tree flashes white and recoils the way it leans (its `actor()` takes anything with an id and a place, and the play scene draws every prop through it), a wind spark flies from the cut, the cuts so far pop up like a damage number ("1/3"), and the mage's own cut kicks the screen. `notes.ts` floats "+2 Wood" up from a felled tree, and `sound.ts` plays `tree-chop` on a cut and `tree-chop` and `tree-crack` on the felling. Each tree's clips come from its layout file, `assets/props/trees/<id>.json`, built by `scripts/treeart.py` (see [ASSETS.md](ASSETS.md)).

Placeholders, chosen by Claude: both rows' numbers (toughness 3, 2 or 3 wood, back after 3 days), the cuts of Flame Gust, Mist and Sandstorm, Wood's sell price, the art (the cut stills, the pine's stump, which is made from the foot of its trunk, the wood chips, the leaf burst and the Wood icon, which are drawn by code), and the two sounds, which nobody has listened to yet. The mage has no clip of his own for cutting: he casts as for any spell.

## The mine

Wes asked for a randomly made mine where the mage fights new groups of monsters and breaks rock and ore for what they hold. He decided its shape on four cards (2026-12-19): endless floors with a lift at every fifth, the way down by beating every monster on a floor or by finding a hole under a rock, earth spells breaking rock (ore takes more hits), and a new group of monsters every few floors. The rules are `src/game/mine.ts`, the floors' layout `src/game/areas/mine.ts` and `areas/mineRooms.ts`, the way in `areas/mountain.ts`, and the tables `src/game/data/mine.ts`. Every number, the room pieces and what each depth band holds are Claude's placeholders.

**The way in.** A footpath leaves the town's north edge (the exit `to-mountain`) for the mountainside, `areas/mountain.ts` (30 by 20 tiles): a shelf of bare stone under a cliff of rock, with the mine's mouth in the cliff and the lift's winch beside it. Walking into the mouth (`mine-in`) takes the mage to the first floor. The lift stands there from the start but only works once a lift stop is reached: `areaIn` hands out `mountainWithLift`, the mountain with the lift's exit `mine-lift`, while `world.mine.lift` is above 0.

**A floor.** `mineFloor(floor, seed)` lays out a floor, 30 by 30 tiles of solid rock, as a 3 by 3 grid of rooms. Each room is a 9 by 9 piece from `mineRooms.ts`, written as letters: rock, floor, a spot where a rock may stand (`r`), one where a monster may stand (`m`), and where the far hole opens (`o`). One room is the entry room (`ENTRY_ROOM`), with the ladder up against its north wall; the rest are picked at random from `ROOMS`. `passages` joins the rooms with a random tree from the entry room that reaches every room, plus one or two passages more so a floor has a loop, each carved three corners wide from room middle to room middle. A doorway that faces the map's edge stays rock. Next, each room but the entry room gets the band's `outcrops` tries at an outcrop of cave rock, one or two corners each way, standing up out of its floor so a room is broken up rather than one wide hall; an outcrop keeps a clear ring of floor round it (so it never narrows a way to less than two corners or closes off a pocket), off the room's middle row and column and off the monsters' spots. Then each rock spot off a passage holds a rock with the band's chance (`rocks`), and every other open corner of a room holds a loose one with the band's `scatter` chance, so a cave is cluttered rather than a bare hall. Loose rocks never stand on a room's middle row or column, which every passage runs along (a rock beside that line still leaves room to pass, so the rooms always join), in the entry room, or on or beside a monster's spot. Each rock's kind is picked by the band's `mix`; one rock out of the entry room hides the hidden hole (a floor with none there gets a stone for it); the band's monsters stand on monster spots out of the entry room; and the far hole's spot is the `o` of the room farthest from the ladder. The same floor and seed always give the same floor, and the last few are kept (`made`), so nothing is laid out twice a step. The floor is fixed data, like every other area; what changes is in the World.

```mermaid
flowchart LR
  enter["enterFloor(world, floor, by)<br/>a new seed from world.rng<br/>world.mine: floor, seed, deepest, lift, cleared"] --> plan["mineFloor(floor, seed)<br/>areas/mine.ts"]
  rooms["ENTRY_ROOM and ROOMS<br/>areas/mineRooms.ts"] --> plan
  band["bandOf(floor)<br/>data/mine.ts: monsters, rocks, mix"] --> plan
  plan --> layout["passages: a tree plus a loop<br/>rocks, the hidden rock,<br/>monster spots, the far hole, the ladder"]
  layout -- "monsters spawned as mine:floor:n" --> state["world.areas.mine<br/>actors, and props[rock].chips"]
  state --> here["mineHere(world)<br/>areaIn for the mine"]
  layout --> here
  here --> view["the floor as it stands:<br/>broken rocks gone, cracked at half,<br/>hole-dug and hole-open with their exits"]
  step["stepMine (after stepLessons)"] -- "effect-landed with chip on a rock" --> state
  step -- "rock-chipped, rock-broken, floor-cleared" --> events["events"]
  step -- "spill()" --> drops["Drops"]
```

**Coming onto a floor.** Every exit into the mine (`to` is `MINE`) goes through `enterFloor` in `stepCrossing` instead of the exit's own `at`. `wayIn` says how he came by the exit's id: a hole (`mine-down:...`) is one floor down, the lift goes to `world.mine.lift`, and the mouth is the first floor (`nextFloor`). `enterFloor` takes a new seed from `world.rng`, so each visit is a fresh floor; it keeps the deepest floor reached and the deepest lift stop (a floor that is a multiple of `LIFT_EVERY`, 5), clears the floor's monsters, their states and its rocks' chips, stands the new floor's monsters, brings down any pieces of a drop still lying on the floor he left, and reports `floor-entered`. He arrives in the middle of the entry room. The ladder's exit (`mine-up`) takes him back out to the front of the mouth. The dev script's `floor <n>` and `area mine` do the same as an edit.

```mermaid
stateDiagram-v2
  direction LR
  mountain: The mountain
  floorN: Floor n (a fresh layout)
  floorNext: Floor n + 1
  mountain --> floorN: the mouth (floor 1), or the lift (the deepest stop)
  floorN --> mountain: the ladder
  floorN --> floorNext: the hidden hole, once its rock is broken
  floorN --> floorNext: the far hole, once every monster is beaten (floor-cleared)
```

**Breaking rock.** Earth spells break rock the way wind spells cut trees (see [Wood cutting](#wood-cutting)). An effect with a `chip` (effects.ts) that lands on a rock adds that many chips to it, kept in `world.areas.mine.props[<rock>].chips`. Sprout chips 1 and Overgrowth 3; the earth in Magma and Sandstorm chips 1; nothing else chips. A rock's `toughness` (`ROCKS` in `data/mine.ts`) is how many chips break it: a stone takes 2 and ore 3, so Overgrowth breaks either at once and Sprout takes two or three casts, and crystal takes 4. Below its toughness a rock reports `rock-chipped`, and from half its toughness `mineHere` shows it with its cracked picture. At its toughness it breaks: its item is spilled on the ground (between `min` and `max` of it, see [Drops](#drops)), it is gone from the floor, `rock-broken` is reported, and if it was the hidden rock the hole under it opens (`hole-dug`) with an exit one floor down. The mage's own chip lands like a blow: `pauseFor` holds the world for a tier 1 hit, and a tier 2 one when the rock breaks.

**Beating a floor.** Once no living monster is left on the floor, `stepMine` sets `world.mine.cleared` and reports `floor-cleared`, and the far hole (`hole-open`) opens at the far room's `o`, with its exit one floor down.

**Depth bands.** `BANDS` in `data/mine.ts` splits the floors into bands, each from its `from` floor until the next band: the monsters that live there, how many a floor holds, how likely a rock spot is to hold a rock and the mix of rocks. The upper band (floors 1 to 5) is the first group Wes asked for, the Rubble Mite (a quick chaser, weak to wind) and the Drip Slime (a slow spitter, weak to fire). The deep band (from floor 6) is a stand-in until the next group is made: the same two with the forest's Lantern Shades among them, more of them, and richer rock. Every band shares one cave look for now. `tests/monsters.ts` checks that no two monsters of one band share a weakness.

**How it looks.** The mine's ground is stone with walls of rock, drawn from `cave.png` (see [Areas](#areas)). The play scene lights the mine as the dead of night whatever the hour (`CAVE_CLOCK`), by a warm light round the mage's staff and a cold blue one at each crystal. A chip plays the toon burst `rock-chip` and pops the chips so far over the rock like a damage number ("2/3", `hitFeelView.ts`); a break plays `rock-break` and kicks the screen; a hole opening plays `hole-open`. The rocks, holes, ladder, lift and mouth are upright cards on the HD stage (`shapes.json`; the holes lie flat). `sound.ts` plays `rock-chip`, `rock-break` and `hole-open`, `mine-ladder` on the way in at the mouth and `mine-lift` down the lift, and the `mine` track while he is in the mine. The art is PixelLab's, cut by `scripts/mineart.py` (see [ASSETS.md](ASSETS.md)).

## Tower upgrades

`src/game/upgrades.ts` and the table `src/game/data/upgrades.ts`. The upgrades are what the mage saves gold for: five things for his tower, ordered from Isolde the smith at the order book beside her in front of the smithy, each paid for in gold and materials and built overnight. Each one then shows in the tower room and on the tower outside. The rules check every order themselves, as they do for the store and the bench: the screen only asks.

| Upgrade (`id`) | Kind | Costs | What it gives once built |
| --- | --- | --- | --- |
| Stew pot (`pot`) | mage | 60 gold, 4 firewood | 25 more maximum health (`UPGRADE.hp`), and the same 25 healed at once unless he is down |
| Mana crystal (`crystal`) | mage | 80 gold, 2 ore | 25 more maximum mana (`UPGRADE.mana`), and the same 25 given at once |
| Drying rack (`rack`) | tools | 70 gold, 2 firewood, 2 imp thorns | Every gathering spot gives one more (`gatherBonus`, read by `stepGather`) |
| Copper still (`still`) | tools | 90 gold, 2 ore, 2 redcaps; only once the bench is mended (`needs: 'brewing'`) | A brew takes half its time, rounded up (`brewTime`, read by `startBrew`) |
| Rune door (`door`) | mage | 120 gold, 3 ore, 2 imp thorns | Mana comes back a point every 22 steps instead of every 30 (`regenSteps`, read by `stepMage`) |

`world.tower.upgrades` is `{ built, order }`: the ids built, in the order they were built, and the one on order with the day it was ordered, or null. `hasUpgrade(world, id)` is what the rest of the game asks. A save from before the upgrades gets the empty slot from the save's fill (see [Saves](#saves)); there was no version bump.

```mermaid
flowchart TD
  use["interact at the order book<br/>(town, use: orders)"] --> open{"ordersOpen?<br/>Isolde alive, 6 AM to 6 PM"}
  open -- "no" --> shut["toast: Isolde takes orders by day"]
  open -- "yes" --> screen["OrdersOverlay<br/>scenes/overlays/orders.ts"]
  screen -- "ask: Act order" --> order["order (upgrades.ts), in stepTower"]
  order --> near{"at the book (nearUse)?<br/>orderBlock: built, one on order,<br/>bench not mended, shut, gold, materials"}
  near -- "refused" --> ref["act-refused: unknown, far, done,<br/>busy, locked, closed, gold or items"]
  near -- "yes" --> pay["gold and materials taken now<br/>order = id and today's day<br/>upgrade-ordered"]
  pay --> night["a later day comes<br/>(sleep, passing out or a defense night)"]
  night --> build["stepUpgrades, first in stepTower:<br/>into built, order cleared,<br/>pot and crystal raise the bars<br/>upgrade-built"]
  build --> look["props with that upgrade draw<br/>in the room and on the tower"]
  build --> toast["toast: Isolde built it overnight"]
```

```mermaid
stateDiagram-v2
  [*] --> none
  none --> ordered: order at the book (upgrade-ordered)
  ordered --> built: first step of a later day (upgrade-built)
  built --> [*]
```

- **One order at a time.** While one is on order every other is refused with `busy`, and a built one with `done`. The checks run in this order: built, busy, locked, closed, gold, items (`orderBlock`); `order` checks first that the id is real and that the mage is within reach of the book (`nearUse(world, 'orders')`). A refusal costs nothing.
- **Built by the next morning.** `stepUpgrades` runs at the top of `stepTower` every step and builds an order once `world.time.day` is past the day it was ordered. Nothing ticks overnight, so whatever moves the calendar builds it. The crystal and the pot raise `maxMana` and `maxHp` once, when built, so they ride in the save with the mage.
- **Isolde's hours.** `ordersOpen` is true while Isolde is alive and the clock is from 6 AM (`ORDERS_OPEN`) to before 6 PM (`ORDERS_SHUT`). Using the book outside that shows a toast and opens nothing ("Isolde takes orders by day.", or "Nobody takes orders now." once she is dead, `smithGone`); once she has died no order can be placed again. What is on order when she dies is still built.
- **The looks.** A prop with `upgrade` set (`Prop.upgrade` in `area.ts`) is part of an upgrade's look: `PlayScene.propSprite` draws its sprite only once that upgrade is built and nothing before, and it is never solid and has no use. `areas/tower.ts` stands one of each in the room (`built`: the pot left of the fireplace, the crystal on its stand against the right wall between the bookshelf and the tea table, giving off a soft violet light (`propLights`), the still below the bench, the rack in the near corner on the left, and the rune rug for the door, flat on the floor between the fire's rug and the doormat). `areas/hill.ts` puts one of each on the tower outside (`onTower`, placed by a point of the tower's own sprite, with its ground line just under the tower's so it draws over the tower and under anyone at the door): the crystal on the spire, a smoking chimney on the roof for the pot, runes round the door's arch, the rack and a copper barrel for the still at its foot. The rug's shape in `assets/props/shapes.json` is `flat` and the door runes', the spire crystal's and the chimney's `decal`, so they throw no shadow of their own (see [Shapes and models](#shapes-and-models)). The order book itself is an ordinary solid prop in `areas/town.ts` with `use: 'orders'` (`ORDERS_USE`).
- **The screen.** `overlays/orders.ts` (menu id `orders`) lists the five with a tick beside one built and an ellipsis beside the one on order. Beside the list: the name, its line, and either what it costs against what he has (short amounts in red) with an Order button, or that it is built or being built. Confirm or a tap on the button asks for the order (`{ kind: 'order', upgrade }`), and the step's answer is written along the bottom ("Ordered. It will be ready by morning." or why not). It works by key and by tap, and a tap outside closes it.
- `upgrade-built` has a toast (`scenes/toasts.ts`); each event has its own sound (`upgrade-ordered`, `upgrade-built` in `scenes/sound.ts`). On a touch screen the big button turns into Order at the book (`useHint` answers `orders`).

Placeholders, all Claude's picks awaiting tuning: which five upgrades there are, their names and lines, every cost, every number they give (25 health, 25 mana, 22 steps, half the brew, one more per spot), Isolde's hours, where the book stands, and where each piece stands in the room and on the tower.

## Spells and the effect pipeline

`src/game/spells.ts` decides what a cast does and `src/game/effects.ts` is the one way anything affects anything. A spell does not know what it is for: it lands effects on targets, and each effect carries a tag (`fire`, `water`, `earth`, `wind`, `heal`, `force`). `landEffect` always reports `effect-landed`, so a request, a prop or a sound can react to a tag reaching a target. On an actor it can also do three things. `damage` only hurts the other team and `heal` only mends the same team, which is a placeholder rule for "no friendly fire". `push` shoves an actor on the other team straight away from whoever landed the effect, in moves of at most 4 pixels through `moveActor`, so it stops at walls, water and other actors, and reports `actor-pushed`; a boss is never pushed. A monster with a hard shell (`shell` on its row, the Shell Crab) that is tucked in, which `shelled(actor)` says is so in the states `idle`, `notice` and `approach`, takes neither damage nor push from the other side: `landEffect` reports `hit-blocked` instead (once per effect that carried damage or a push) and no `actor-hurt`, so no `hit` and no hit pause follow. A slow still takes hold through the shell, and its own side can still heal it. See [Monsters](#monsters). An effect may also carry `cut`, how deep it bites into a tree it lands on; `landEffect` does nothing with it, and [wood cutting](#wood-cutting) reads it from `effect-landed`.

**Element damage.** Every monster row names one element it is `weak` to and a list it `resists` (see [Monsters](#monsters)). `landEffect` works out a hit on an actor of the other side in this order. `baseDamage(effect, weak)` is the effect's own `damage`, or its `bite` when the actor is weak to the effect's element and the bite is more. The mage's own spells are then multiplied by the Power skill (`skillTimes`). A weak element multiplies that by `WEAK_DAMAGE` (2), a resisted one by `RESIST_DAMAGE` (0.5), and a Wet Lantern Shade by its `dousedTimes`. `actor-hurt` carries `weak` or `resisted` (never both: no row resists the element it is weak to), and the hit feel, the damage number and the sound follow from it. A shut shell or `invuln` still stops the whole hit.

`bite` is how the water, earth and wind parts of the mage's spells, which do little or no damage of their own, still hurt a monster weak to them: Sprinkle does nothing to an imp, but it bites a Dusk Moth. Every water, earth and wind effect of a named spell carries one: `WEAK_BITE` (8) on a single rune's spell and on the two-rune spells, `GREAT_BITE` (20) on Downpour, Overgrowth and Gale; a spell built in another shape scales its bite by the shape's `power` like its damage. Nothing else carries a bite, so a ward's or a monster's water hurts nobody by being water. Both numbers are placeholders.

```mermaid
flowchart TD
  eff["an effect lands on an actor of the other side"] --> shut{"shut in its shell,<br/>or invuln?"}
  shut -- yes --> none["no damage<br/>(hit-blocked off a shell)"]
  shut -- no --> base["baseDamage: its damage, or its bite<br/>if the actor is weak to its element and that is more"]
  base --> power["the mage's own spell:<br/>times the Power skill"]
  power --> elem{"the element against<br/>the monster's row"}
  elem -- "weak" --> w2["times WEAK_DAMAGE (2)"]
  elem -- "resists" --> r2["times RESIST_DAMAGE (0.5)"]
  elem -- "neither" --> one["times 1"]
  w2 --> dz["times dousedTimes<br/>(a Wet Lantern Shade)"]
  r2 --> dz
  one --> dz
  dz --> hurt["hurt(): actor-hurt with weak or resisted,<br/>then hit, the number, the sound"]
```

```mermaid
sequenceDiagram
  participant W as stepWorld
  participant M as stepMage
  participant P as stepSpells
  participant E as landEffect
  participant S as PlayScene
  W->>M: Intent (cast pressed)
  M-->>W: cast-start
  Note over M: beginCast picked the spell and spent its mana.<br/>He shuffles for castSteps
  M-->>W: cast-end
  W->>P: this step's events
  P-->>W: spell-cast (and spell-discovered the first time)
  P->>E: spray and ring land at once
  loop every step
    P->>P: shots move
    P->>E: a shot that meets an actor or solid prop lands<br/>(it flies over its own side's obstacles)
  end
  E-->>W: effect-landed, actor-hurt, actor-healed, actor-died, actor-pushed,<br/>or hit-blocked off a shell
  W-->>S: all events
  S->>S: spellFx.ts starts the spell's particles
```

A spell has one of three shapes (`Shape` in `data/spells.ts`); a bolt flies as a shot, kept in `world.spells.shots` until it lands:

| Shape | Reaches |
| --- | --- |
| `bolt` | Flies the way the caster faces, or straight at the nearest foe within 30 degrees of that and within its range (`aimShot`); lands on the first actor or prop (its hit box, see [Areas](#areas)), or bursts at the end of its range. It flies over obstacles of its caster's own side (the mage's raised barriers, the inn's door) and lands on the other side's (a request's fallen tree is `wild`) |
| `spray` | A circle in front of the caster; lands on every actor whose hurt box it touches, every prop in it and the tile at its centre |
| `ring` | The caster, every actor whose hurt box is within its radius and every prop within its radius |

For a spray or a ring, `spell-cast` also carries `at`: the middle of the circle (for a spray, `dist` pixels in front of the caster, or toward his locked target) and its radius, for whatever reads the ground under a spell; today that is [the garden](#the-garden). A bolt carries none: its shot lands where it bursts.

**Aim assist.** The mage faces one of eight ways and a monster is rarely dead on one of them, so `aimShot` in `spells.ts` picks the way a shot leaves: at the nearest living actor of the other side that is within `AIM_CONE` (30 degrees, just past half the 45 between two facings) of the caster's facing and within the shot's range, and when there is none, at the nearest prop with a `hit` box (Wick's lantern) inside the same cone and range, so a spell meant for a thing finds it as one meant for a foe does. With neither it flies the way he faces. It never bends toward his own side, and a foe always comes before a prop. The mage himself does not turn, and nothing on screen marks the target. Sprays and rings are not aimed.

**Under an aim lock** (see [Actors and the mage](#actors-and-the-mage)) the mage's spells go at his target instead: a shot leaves straight at it whatever the angle or distance, and a spray's circle is laid `dist` pixels toward it, not just along the nearest of his eight facings. Rings are centred on him as always.

The fourteen named spells are rows of `data/spells.ts`, one for every combination, each in its own shape. Decided: the same rune twice is an empowered version of that rune's spell, and Gust's cut of 1 and Gale's of 3 (three casts and one to fell a tree). Every other name and number is a placeholder:

| Runes | Spell | Shape | Lands |
| --- | --- | --- | --- |
| fire | Fireball | bolt | `fire`, 10 damage |
| water | Sprinkle | spray | `water`, bite 8 |
| earth | Sprout | spray | `earth`, bite 8 |
| wind | Gust | spray | `wind`, 2 damage, push 28, cut 1, bite 8 |
| fire + fire | Great Fireball | bolt, faster and further | `fire`, 24 damage |
| water + water | Downpour | spray, wide | `water`, bite 20 |
| earth + earth | Overgrowth | spray, wide | `earth`, bite 20 |
| wind + wind | Gale | spray, wide | `wind`, 5 damage, push 60, cut 3, bite 20 |
| fire + water | Steam | ring | `fire`, 8 damage; `water`, bite 8 |
| fire + earth | Magma | bolt, slow and short | `fire`, 18 damage; `earth`, push 8, bite 8 |
| fire + wind | Flame Gust | spray | `fire`, 9 damage; `wind`, push 16, cut 1, bite 8 |
| water + earth | Heal | ring | `heal`, 15 HP |
| water + wind | Mist | ring, wide | `water`, bite 8; `wind`, cut 1, bite 8 |
| earth + wind | Sandstorm | ring | `earth`, 5 damage, bite 8; `wind`, push 32, cut 1, bite 8 |

**The spell grammar.** Decided (Wes, 2026-12-18): a spell is its elements (one or two runes) and a shape, chosen at each cast (design: the Claude Doc [Spellhaven: Spell crafting](https://claude.ai/artifact/SKyWvzXzeGYY8869muDgiD)). `data/spells.ts` holds that grammar, and the shape keys (see [Runes and the grimoire](#runes-and-the-grimoire)) cast it. `spellFor(runes, shape?)` gives the spell for any combination in any shape: with no shape, or the named spell's own, the named row itself; with another, a row built from the named one by `reshape` and kept, so the same parts always give the same row. A built spell's id is the named one's and the shape (`steam:bolt`), its name the combination's `word` and the shape's name (Steam Bolt), and it lands the same tags, pushes and cuts. `SHAPES` says how it scales: mana and cast time by the ratio of the two shapes' `mana` and `cast`, damage, bite and healing by their `power` (a wider shape hits each target softer), and its reach is the shape's `reach` for one rune, the same rune twice or two different ones. `findSpell(id)` and `spellRow(id)` read either kind of id, so everything that is handed a spell id (the cast, a shot, the garden, sound) works with built spells. `everySpell()` lists every combination in every shape. The shape numbers are placeholders.

**Walls.** A spell in the Wall shape (`{ kind: 'wall', dist, len }`) rises as a line `len` long across the caster's aim, its middle `dist` in front of him (`raiseWall` in `spells.ts`). It lands its effects once on every actor and prop within `WALL_REACH` of that line and on the tiles under it, the way a spray lands on its patch, so a wind wall shoves monsters off the line first. Then a pillar stands every `PILLAR_GAP` pixels along the line wherever one has room (`canStand`), as an obstacle actor on the caster's side: its row is `spell-wall:<spell id>` (`isPillar` and `pillarSpell` in `actors.ts`), its feet `PILLAR_FEET` and its HP `PILLAR_HP`. A pillar blocks walkers as any obstacle does, a monster's blows can knock it down, and shots of the caster's side fly over it as they fly over his barriers. `isDefenseActor` leaves pillars out, so the defense night never counts, draws or clears them; but the march's flow field counts a pillar of the town's side as it counts a raised barrier (see [The defense night](#the-defense-night)), so a wall in the town holds up the monsters of the night. `stepWalls` counts each pillar's `t` up in every area, not only his, and after `WALL_STEPS` (4 s) sets its HP to 0 and reports `wall-fell`; the end of the step sweeps it away. `wall-raised` lists the pillars that rose. On the beach an Earth wall in the tide's way sets as a sandbank instead and stands until the sea goes back out ([The tide](#the-tide)). All the numbers are placeholders.

```mermaid
flowchart LR
  runes["runes<br/>(fire, water)"] --> sf["spellFor(runes, shape)"]
  shape["shape<br/>(bolt, spray, ring, wall)"] --> sf
  sf --> own{"no shape, or the<br/>named spell's own?"}
  own -- yes --> named["the named row<br/>(Steam)"]
  own -- no --> re["reshape: scaled by SHAPES,<br/>kept by id (steam:bolt)"]
```

### Spell effects

Effects on screen are looks, not rules. The spells' effects, and the world's flames, smoke, sparks, drips and puffs, are particles: small low-poly 3D shapes (sparks, embers, tongues of flame, drops, puffs, rocks, leaves, crosses) with flat cel shading and an ink shell, and a few flat bits (stars, hearts, runes, rings and pools on the ground, ribbon trails). No sprite or sheet has a flame or smoke drawn in. `ParticleFx` (`src/scenes/particleFx.ts`) belongs to the play scene and starts plays of emitters three ways:

- **Spells.** It reads each step's events and starts the spell's play from `recipeFor` (`spellBuilder.ts`), and each step it starts the trail of any new shot in `world.spells.shots`. A named spell plays its own recipe from `spellRecipes.ts`. A spell cast in another shape gets a recipe built from its parts and kept: the shape's emitters for each element (a bolt's trail and hit, a spray's stream and splash, a ring's burst at the feet, a wall's rise along its line and a stamp at his feet; fire as embers, water as drops, earth as rocks, wind as puffs), bigger for the same rune twice and smaller each for two different ones, which add a blend of their own where the spell lands (steam for fire and water, magma drops for fire and earth, fire streaks for fire and wind, healing crosses for earth and water, mist for water and wind, sand for earth and wind).
- **Bursts.** `burst(name, x, y, h)` plays one of `BURSTS` (`worldRecipes.ts`) once where something happened: hit sparks and flashes (`hitFeelView.ts`), the fizzle's puff, a mend, crumbs and hearts as he eats or drinks (`worldFx.ts`), the defenses going off (`defenseView.ts`), a monster's last puff (`monsterView.ts`), wood chips and leaves (`timberView.ts`), a request cleared off the map.
- **Steady effects.** `hold(key, name, x, y, h)` keeps one of `STEADY` going at a spot for as long as it is asked again each step: a held play has a lease (`HOLD_LEASE`, a quarter of a second) that each `hold` renews, and moves to the new spot. Before stepping the sim, `PlayScene.holdSteady` holds what burns, smokes or drips on the props of the area (`propFx.ts`, by the sprite each prop shows, so the cold hearth has no fire and the banked forge only low flames), the cauldron's bubbles or glint (`brewFx`), frost on each slowed monster (`slowedFx`), the mud round each frost ward whose ground is mud (`moatFx`), each lasting state on whoever holds it (`statesFx`, see [Lasting states and reactions](#lasting-states-and-reactions)), each glob in the air (`spitFx`) and each standing pillar of a wall spell (`ParticleFx.pillars`, which holds the look `pillarLook` in `spellBuilder.ts` builds from the spell's elements: a column of flame, a fountain, three stacked stones or a whirlwind, and with it `sandbank` on a pillar set as a bank against the tide; `wall-fell` plays its fall where it stood, and `wall-banked` plays `bank-set`). A pillar has no sprite: the play scene draws nothing for it but these particles. They are held from the step, not the draw, so they also run when the dev tools step the game without drawing.

Then it steps `Particles` (`particles.ts`) one sixtieth of a second.

```mermaid
flowchart LR
  ev["events: cast-start, spell-cast, shot-burst, wall-fell, wall-banked"] --> sfx["ParticleFx.onEvents<br/>particleFx.ts"]
  shots["world.spells.shots<br/>(new shots each step)"] --> sfxs["ParticleFx.step"]
  rec["spellRecipes.ts<br/>CAST and a recipe per named spell"] --> build["recipeFor (spellBuilder.ts)<br/>a named recipe, or one built<br/>from shape and elements"] --> sfx
  views["hitFeelView, worldFx, defenseView,<br/>monsterView, timberView"] --> burst["ParticleFx.burst<br/>BURSTS (worldRecipes.ts)"]
  hold["PlayScene.holdSteady: propFx.ts, brewFx,<br/>slowedFx, moatFx, statesFx, spitFx, pillars"] --> held["ParticleFx.hold<br/>STEADY (worldRecipes.ts)<br/>renews a lease each step"]
  sfx --> sim["Particles.start: a play<br/>(emitters, anchors, the way it faces)"]
  sfxs --> sim
  burst --> sim
  held --> sim
  sim --> step["Particles.step: spawn, move, ride anchors,<br/>bounce or splash at the ground, age out,<br/>end a held play whose lease ran out"]
  step --> draw["ParticleFx.draw: each particle's look at its age"]
  draw --> toon["HdView.toon: ToonFx (engine/toonFx.ts)<br/>instanced meshes + ink shells, flats, trails, ground rings"]
  draw --> light["HdView.light: a light where a particle glows"]
```

- **Where a play stands.** An emitter names its anchor (`at`): the caster's `feet`, his `staff` tip (`STAFF` in `spellRecipes.ts`), the `target` middle of a spray, a `shot` in flight, or the `hit` where a shot burst. A cast's play (`CAST`, the rune circle on the ground and the glow on the staff, started at `cast-start`) is anchored on the mage, rides along as he moves (`carry`, `follow`) and goes as soon as he is no longer casting. A spell's own play is fixed where it went off, turned to the way he faced (emitters are written facing east). A shot's play follows its shot by object, and ends when the shot is gone from the list. Every world effect plays at its `hit` anchor; a held one's anchor moves with each `hold`, and a `follow` particle (the frost ring, the glob itself) rides it.
- **Where on a prop.** `propFx.ts` gives each effect's spot from the prop's base point, east, south and up, read off its sprite or model: on an upright card, a pixel (sx, sy) is `onCard` (one pixel in front of the card, as high as the pixel is above the foot). A fire sits far enough in front of its model's faces that no tongue starts inside them.
- **The sim.** Each particle is plain numbers: place, speed, drag, gravity, what it does at the ground (die, bounce, splash, stop), size from start to end, a colour ramp from the Inkwell palette (`RAMPS`), a glow, and some ways of moving other than flying free (an orbit, a coil, a helix). `look` gives its size, colour and alpha at its age. The sim has its own seeded random numbers, never the World's, and nothing of it is saved; the scene clears it where it clears the effect sheets (waking, changing area, ending a day, resting).
- **The draw.** `ToonFx` keeps one instanced mesh per shape and an ink copy of it a little larger (`HULL`, 1.5 map pixels) drawn from the inside in ink colour, so each shape gets an outline like the rest of the stage. A tongue of flame is a seven-sided teardrop that stands up, leans the way it drifts and flickers taller and shorter; overlapping tongues merge under one ink line. Its scene stands in map space through the stage's `STRETCH`. `Diorama.end` draws it into the scene target after the soft copies, before the final pass, so the particles get the stage's ink but are not bloomed; what glows lights the ground through the stage's own lights instead (`HdView.light`). The soft copy has no particles in it, so each solid toon pixel leaves the scene's alpha at 0 (everything else leaves 1), and the final pass keeps those pixels sharp: otherwise an effect where the picture is out of focus (smoke off the tower's chimney, at the top of the screen) would be swapped for the blurred copy and vanish.
- Effect sheets (`src/game/fx.ts`, drawn by `worldFx.ts`) are left only for marks and rings: the warning rings and a glob's shadow, the monster's notice mark, the aim lock's ring and the Shell Crab's circling stars (`assets/fx/effects.json`). `src/game/fx.ts` holds their frame maths so it can be tested in Node. Each list belongs to the play scene.
- **In the asset lab.** The test ground's list has every burst and steady effect under Effects (`fx:<name>`): a burst plays every 1.5 seconds beside the mage, a steady one is held there.

## Lasting states and reactions

Decided (Wes, 2026-12-18, the spell crafting design): elements leave lasting states on what they land on, and the next element reacts with the state. `src/game/states.ts` holds them in `world.states.actors`, a record by actor id of the state held (`id`), the steps it has `left`, and who put it there (`by`, `team`). The mage, monsters and villagers hold states (`holdsStates`); props that catch fire hold them too (below); other props and the ground do not (crops have their own rule, see [The garden](#the-garden)). Decided (Wes, 2026-12-18, "No friendly fire"): an element leaves no state on its own side, so the mage's spells never set one on himself and a monster's never on another monster. Villagers are the exception: his water and earth do soak and muddy them, but fire never lands on a villager (`landElement` returns before it reacts), so one is only ever Wet or Muddy (see [Villagers and talk](#villagers-and-talk)). A state is dropped when its holder dies or is no longer in the mage's area.

`landEffect` (`effects.ts`) calls `landElement` last, for any `fire`, `water`, `earth` or `wind` effect that lands on a living actor of the other side or a villager, unless the effect says `react: false`. That one call reads the state it finds and the element that arrived, and follows this table. It reports a `reaction` event and, when the state changes, `state-changed` (`from`, `to`, `why`, and the holder's `row`, so the scene can pick a monster's own look and sound).

| Lands on | nothing | Wet | Burning | Muddy | Baked |
| --- | --- | --- | --- | --- | --- |
| fire | Burning, if its row `burns` (caught) | cleared, and a steam scald (steam) | longer | Baked (baked) | nothing |
| water | Wet (wet) | longer | Wet (doused) | cleared (washed) | nothing |
| earth | nothing | Muddy (muddied) | cleared (smothered) | longer | nothing |
| wind | nothing | cleared (dried) | sets burning every stateless foe that burns within `FAN_REACH` (fanned) | cleared (dried) | nothing |

```mermaid
stateDiagram-v2
  [*] --> Wet: water
  [*] --> Burning: fire, on something that burns
  Wet --> [*]: fire (steam scald), wind, wears off
  Wet --> Muddy: earth
  Burning --> Wet: water
  Burning --> [*]: earth, wears off
  Muddy --> Baked: fire
  Muddy --> [*]: water, wind, wears off
  Baked --> [*]: wears off
```

- **What each does.** Wet: pushes on it go `WET_PUSH` (1.5) times as far (`pushShare` in `shove`). Burning: every `BURN_EVERY` steps (a second) it loses `BURN_DAMAGE`, if the one who lit it is on the other side; that hurt is an `actor-hurt` marked `dot`, so `noteHits` gives it tier 0, no pause and no knockback, and a monster is not staggered by it. Muddy: it walks at `MUDDY_SPEED` (half). Baked: it cannot move (`speedShare` 0), and a monster neither thinks nor counts its clip on, so it holds its pose. `speedShare` is read in `steer` for the mage and in `stepMonsters`.
- **Steam.** Fire on something Wet clears it and lands `fire` for `STEAM_DAMAGE` on every other-side actor within `STEAM_REACH`, with `react: false` so the scald starts nothing more, and `seeps`, so it gets into a shell.
- **Each monster's own reaction** (fields on its row in `data/monsters.ts`, from the design's monster tactics):
  - Lantern Shade, `dousedTimes: 2`: while Wet its lantern is out, and `landEffect` multiplies the damage of every hit on it by 2 (`douseTimes`), on top of its weakness to water. It shows the `doused` clip (eyes shut, lantern dark) in place of idle and walk, its light in the stage goes out, and `lantern-out` / `lantern-relit` play with a burst when it gets Wet and when that ends.
  - Shell Crab: fire on it while it is Wet steams inside the shell, so the hit and the scald get through even when it is tucked in (no `hit-blocked`).
  - Bramble Imp, `spreads`: while Burning, every burn tick (`BURN_EVERY`) it sets Burning every stateless foe that burns within `SPREAD_REACH` (32 pixels), as fanning does (reaction `caught`). The Capling burns but does not spread it.
  - Capling, `muddyStill`: while Muddy it cannot spit. In reach of its target it waits instead of winding up, and spits again once the mud is gone.
- **Lengths.** Each state lasts `STATE_STEPS` (Wet 20 s, Burning 4 s, Muddy 8 s, Baked 3 s); the same element again adds that much once more, up to `LONGEST` (2) times it. `stepStates`, right after `stepSpells`, counts each down and reports `state-changed` with `why: 'wore-off'` at 0.
- **Spells that are already a reaction.** A named spell whose two elements would react with each other on landing marks one of them `react: false`, so Steam does not douse what it hits, and Magma, Mist and Sandstorm leave the state their first element makes. Built spells copy that from the named row (`reshape` copies each effect whole).
- **Looks and sounds.** `statesFx` (`worldFx.ts`) holds a steady effect on each holder for as long as its state lasts (`state-wet`, `state-burning`, `state-muddy`, `state-baked` in `worldRecipes.ts`), and `fxFromEvents` plays a burst for each reaction (`react-steam`, `react-douse` and so on, `state-soak` for Wet) and for Burning and Baked wearing off (`burn-out`, `bake-break`). Each reaction has its own sound, a burn tick replaces the hit sound, and the two wearing off have theirs (`soundsForEvents`). Only the Lantern Shade has a clip of its own for a state (`doused`, for Wet); otherwise the particles show it, and Baked holds the pose.
- **Props that catch fire.** A prop whose entry in its area says `catches` (`area.ts`) holds Wet or Burning, in `world.states.props` keyed `<area>/<prop>` (`propKey`). `landEffect` calls `landPropElement` for any element effect that lands on a prop (spells land on the props of the mage's area), unless it says `react: false`. It follows the table above, but a prop is never Muddy or Baked: earth on a Wet prop leaves it be, fire on a Wet one only steams (no scald), and wind on a Burning one fans the flames onto every stateless prop that catches within `FAN_REACH`. It reports `reaction` with `prop` in place of `actor`, and `prop-state-changed` (`area`, `prop`, `from`, `to`, `why`). `stepStates` counts props down first, in every area. Two options on `catches`: `fed`, a fire that does not burn out by itself, only when it is put out (Tobin's hay bales, `hay-1` to `hay-3`); and `burnsTo`, the stage the prop is put in when its fire burns out, which also reports `brambles-burned` and marks the `prop-state-changed` `gone` (the forest path's four bramble patches, `brambles-1` to `brambles-4`, burn to stage 1, which draws nothing). A prop in its `burnsTo` stage is gone for spells: `spellArea` (`here.ts`) is the mage's area without those props, and every spell shape and shot reads it in place of `areaHere`, so nothing lands on or is stopped by burned brambles. `lightProp` sets one alight without a spell (a request that opens with the hay on fire), `clearProps` takes the states off a request's props when it ends, and each morning `clearAllProps` clears them all, so nothing burns or stays soaked overnight. `statesFx` holds the look part way up the prop (`PROP_LOOK_UP` of its height, `PROP_LOOK_FORE` toward the camera), with a blaze of its own for a fire (`prop-burning`).
- All the numbers, and which monsters burn (`burns` on the Bramble Imp, the Capling, the Dusk Moth, the Bark Ram and the Briar Mother), are placeholders, as are `dousedTimes` and `SPREAD_REACH`, and which props catch fire.

## Monsters

`src/game/monsters.ts` and the table `src/game/data/monsters.ts`. A monster is an actor on the `wild` team with a brain kept beside it in `world.monsters.brains[id]`: its home, its target, where its hit is aimed, and any knockback still playing out. `stepMonsters` runs each living monster in the mage's area through one state machine.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> notice: a target comes within its notice distance, or it is hit (monster-noticed)
  notice --> approach: after 18 steps
  approach --> windup: target within range (monster-windup)
  approach --> idle: target dead, too far, or too far from home
  windup --> strike: after the row's windup steps (monster-strike)
  strike --> recover: after the row's strike steps
  recover --> approach: after the row's recover steps
  windup --> stagger: a hit at or above its poise
  strike --> stagger: a hit at or above its poise
  approach --> stagger: a hit at or above its poise
  stagger --> approach: after 16 steps
```

The wind-up is the warning that makes a hit fair. The monster stops, and where the hit will land is fixed at that moment in `brain.aim`, so the mage can walk out of it or gamble on finishing a cast. A property test checks that no monster hit ever lands without a full wind-up first. Idle monsters away from home walk back to it.

| Monster | Behavior | Its strike | Weak to | Resists | Numbers (placeholders) |
| --- | --- | --- | --- | --- | --- |
| Bramble Imp | `chaser`: runs at its target faster than the mage walks | A lunge along the direction it aimed, hitting the first one it reaches | fire (decided) | earth | 24 HP, 6 damage, wind-up 20 steps |
| Capling | `spitter`: stays at range and backs off when its target comes close | Lobs a glob (`world.monsters.spits`) at the spot its target stood on; it lands up to 70 steps later and hurts whoever is within 18 pixels | wind (decided) | water | 20 HP, 8 damage, wind-up 36 steps |
| Lantern Shade | `brute`: slow | Slams the ground just in front of it; everyone within 34 pixels is hit | water (decided) | fire | 40 HP, 18 damage, wind-up 48 steps |
| Shell Crab | `chaser` with a hard shell (`shell`): slower than the mage walks, and nothing hurts or shoves it until it opens up to attack | A pinch along the direction it aimed, the same lunge as the Imp's | earth (Claude's pick, not reviewed; it only counts while the shell is open) | water, fire | 24 HP, 7 damage, wind-up 34 steps, recover 150 (two and a half seconds open after its pinch: Wes asked for a longer opening); drops a seashell 3 times in 4 |
| Rubble Mite | `chaser`, in packs (see [The mine](#the-mine)) | A lunge | wind | fire, earth | 18 HP, 6 damage, wind-up 22 steps |
| Drip Slime | `spitter` | Spits water at a spot, like the Capling's glob | fire | water | 26 HP, 7 damage, wind-up 40 steps |
| Dusk Moth | `chaser` that `flies`: passes over raised barriers and pillars until it is Wet | A diving lunge | water | wind | 16 HP, 5 damage, wind-up 24 steps, poise 0 |
| Bark Ram | `chaser`, slow and tough, `siege: 2` | A charge; its hits on a barrier, a pillar or the inn's door do twice their damage | fire | wind, earth | 56 HP, 12 damage, wind-up 40 steps |
| Balm Toad | `mender`: keeps back like a spitter and hurts nobody | A croak that gives `mends` (10) HP back to every other living monster within 90 pixels | earth | water | 30 HP, wind-up 44 steps |
| Briar Mother (boss) | `brute`, with two moves | `slam`: the ground in front of her, everyone within 46 pixels. `call`: two Bramble Imps rise beside her | fire | earth, water, wind | 340 HP, slam 18 damage, order slam, call, slam, slam |
| Slag Golem (boss) | `brute`, with two moves | `stomp`: everyone within 50 pixels. `hurl`: a boulder from up to 190 pixels away that lands like a glob and hurts whoever is within 30 | water | fire, earth | 440 HP, stomp 22 and boulder 16 damage, order hurl, stomp, hurl, hurl, stomp |

- Every hit goes through `landEffect` with the row's tag and damage, the same as a spell, so it can hurt villagers as well as the mage.
- Each monster has one weak element (the row's `weak`) and one or more it resists (`resists`), never the same one. `landEffect` multiplies the damage of an effect with the weak tag by `WEAK_DAMAGE` (2) and of a resisted tag by `RESIST_DAMAGE` (0.5), whoever landed it (a spell, a trap), and marks the `actor-hurt` and `hit` events `weak` or `resisted`; a spell of the weak element bites even where it does no damage of its own (see [Spells and the effect pipeline](#spells-and-the-effect-pipeline)). The amount sets the hit tier, so a weak hit is often a bigger one. Decided by Wes (2026-12-19): weak is double and resisted half. Which monster resists what is Claude's pick, chosen so that no one element answers a whole raid; fire, the plain choice, is resisted by four of them.
- Monsters walk straight at their target with `moveActor` and slide along whatever is in the way. There is no path finding.
- A hit knocks a monster back (more for a harder hit, less for a heavy monster) through `moveActor`, so it never ends up inside anything. A hit at or above the row's `poise` also staggers it and cancels its wind-up (and a boss's move, so it picks again): a fireball interrupts an Imp or a Capling, not a Lantern Shade. The Dusk Moth's poise is 0, so any hit staggers it. A boss is knocked back by hits but never pushed by a spell's `push`.
- Decided by Wes (2026-12-14): monsters drop materials by chance. A monster that dies rolls each of its row's drops on its own with the World's random numbers, so it can leave nothing, and spills what it rolled on the ground where it died (see [Drops](#drops)); a drop may give more than one (`count`): the bosses drop several of each of theirs every time. A row's first drop is its own material and comes most of the time; the rest are a bonus now and then. Bramble Imp: a thorn at 0.85 and a herb at 0.5. Capling: a redcap at 0.75 and a herb at 0.25. Lantern Shade: ore at 0.75 and a redcap at 0.3. The chances are tuning.
- A monster of the defense night has `march` set on its brain and follows different rules while it has nobody to fight: see [The defense night](#the-defense-night). A `slow` effect (the frost ward) sets `brain.slow`, and a slowed monster walks at 45% speed until it runs out.
- `spawnMonster(world, area, row, id, x, y, hpTimes)` adds one during play (the defense night's waves use it, and a boss's call); `hpTimes` scales its health (a raid's boss at half on the first night, or grown on a later one). A boss gets its row's `boss.feet` and its bigger `body`. `world.monsters.calm = true` (or `calm` in a script) makes them all stand still, for tests of other things.
- The town is safe by day: `town.spawns` is empty, so no monster lives there, and the only monsters ever in the town are the defense night's (`night:N`, and `night:N:cK` for the imps a boss calls), which the night walks in from the gates and takes off the map when it ends (see [The defense night](#the-defense-night)). A property test checks it for every day, hour and run of presses. The hill and the tower room have none either; the beach has its three Shell Crabs.
- Where the forest's monsters start is a stand-in: eight spawns, three in the far clearing (`far-1` to `far-3`: an Imp, a Capling and a Shade) with a second Shade south of it (`far-4`), two in the south grove (`grove-1`, an Imp, and `grove-2`, a Capling), and one each in the clearings nearer the town (`north-1`, an Imp, and `west-1`, a Capling). Which appear where, and on which days, is not decided.
- The forest and the beach stay wild: a spawn marked `returns` (`Spawn.returns` in `area.ts`) puts its monster back the morning after it was beaten. `stepMonsters` calls `returnMonsters` first on a step whose events hold `day-started`, and it adds one only where that spawn's monster is not already on the map. Every forest spawn and every beach spawn is marked, and they are the only spawns that name a monster.

**The shell.** The Shell Crab lives on the beach and comes on the defense night with the `deep` and `dusk` raids. While it stands, notices or walks up (`idle`, `notice`, `approach`) it is tucked in its shell, and `shelled` in `effects.ts` makes `landEffect` turn away every hit and shove from the other side with `hit-blocked` (see [Spells and the effect pipeline](#spells-and-the-effect-pipeline)). It can be hurt only from its wind-up to the end of its recovery, and while a hit has staggered it, so the fight is waiting for the wind-up and hitting back. On screen it unfolds during the wind-up, slumps dazed while it rests after its pinch, and stars circle its head while it rests open and while it is staggered (see the drawing notes below). A blocked hit hurts nothing, but at the end of `stepMonsters` it still tells a monster with no target who threw it: the thrower becomes its target, an idle one starts noticing, and `monster-noticed` is reported. The hard shell was Wes's pick; the name, the numbers and when it is open are Claude's and not reviewed.

```mermaid
stateDiagram-v2
  state "Tucked in: idle, notice, approach<br/>hits and shoves bounce off (hit-blocked)" as shut
  state "Open: windup, strike, recover, stagger<br/>hurt and shoved like any monster" as open
  [*] --> shut
  shut --> shut: a blocked hit (it notices the thrower)
  shut --> open: target within range (monster-windup)
  open --> shut: recovered or stagger over (back to approach)
```

Drawing is in `src/scenes/monsterView.ts`. Every action has its own strip of frames, described by `assets/monsters/<id>/<id>.json` (the same shape as the mage's sheet), and the clip shown follows the monster's state:

| State | Clip | How it plays |
| --- | --- | --- |
| `idle`, `notice`, the end of `recover` | `idle` | Loops. Noticing adds a small hop under the "!" |
| `approach`, and `idle` while walking home | `walk` | Loops |
| `windup` | `windup` | Once, spread over that monster's whole wind-up. On top of it the monster turns steadily redder until it strikes (`WARN_GLOW`: the kit's `hp` red laid over the sprite, from 0.15 to 0.65 strong, through `HitFeelView.actor`). Nothing shakes or blinks; the white hit flash still wins on a step it was just struck. Wes picked the steady glow; the strengths are Claude's |
| `strike`, then into `recover` | `attack` | Once, from the strike on |
| `stagger` | `hurt` | Once, over the stagger |
| A shelled monster (the Shell Crab, which has these two strips) standing in `idle` or `notice` | `tuck` | Once, folding into its shell, then held on its last frame; in `notice` it shows that last frame from the start |
| A shelled monster moving (`approach`, and `idle` while walking home) | `scuttle` | Loops: shuffling along shut |
| A shelled monster with a `dazed` strip (the Shell Crab) in `recover`, once the attack clip has run out | `dazed` | Loops: slumped with its pincers on the sand, the opening to hit it. It shows this in place of `idle`, since it can still be hurt |
| A monster with a `doused` strip (the Lantern Shade) while it is Wet, in place of `idle` and `walk` | `doused` | Plays into its droop, then loops the drooping frames (from the clip's `from`): eyes shut, lantern dark. Its light in the stage is out too (`PlayScene`) |
| A boss in `windup` and `strike` | `<move>-windup`, `<move>-attack` | A boss's sheet has no `windup` or `attack`: each of its moves has its own pair, picked by the move it is making (`slam-windup`, `stomp-attack` and so on) |
| A flier with a `soaked` strip (the Dusk Moth) while it is Wet, in place of `idle` and `walk` | `soaked` | Loops: walking along the ground with wet wings |
| (removed from the World) | `death` | Once, by the scene: `remainsFromEvents` notes each `actor-died`, `drawRemains` plays the clip where it fell, then a dust puff and a fade. Like effects, these are never saved |

Standing is the only clip shared between states, since noticing and catching its breath are both just standing. The Shell Crab's `windup` strip begins with its tuck played backwards, so the wind-up shows it unfolding out of the shell, the sign that it can now be hurt. After an attack it rests in its `dazed` strip rather than standing, so it looks different whenever it can be hurt; Wes asked for that, and the rule in [CLAUDE.md](../CLAUDE.md) that a sprite shows each state with its own animation where it can. Its `idle` and `walk` strips are cut too but are not shown in play while it has `dazed`, `tuck` and `scuttle`; the asset lab still lists them. While it is open after its pinch (`recover`) or staggered, stars circle above its head (`open-stars` in `effects.json`, drawn `STARS_UP`, 40 pixels, above its feet), the sign that it can be hurt: in `recover` three, then two, then one as its rest runs out, and three in `stagger`. Nothing extra shows during its wind-up, where it can also be hurt; the red glow shows then. The circling stars were Wes's pick. Monsters face south only for now. A slam or a glob also gets a warning ring on the ground at `brain.aim`, the ring nearest its radius (`ringFor`: `warn-ring-small`, `-mid`, `-large`, or `-boss` for a boss's slam or stomp), and a glob in the air is drawn on an arc over its shadow; a boss's boulder is the toon effect `boulder`, thrown from higher on a higher arc. Once a monster is up and about (not idle, or hurt, or marching), the pip of the element it is weak to shows over its head (`elementPip`, the kit's `pip_fire` and so on), beside its small health bar once it is hurt; a flier's sits higher while it flies. A boss has neither over its head: they are on the night's panel.

**Raiders.** Three monsters are made for the defense night and live nowhere else, each with one trick there (`tests/raiders.ts` plays each alone):

- **Fliers** (`flies`, the Dusk Moth). `flying(world, a)` is true for a flier unless it is Wet, so a soaking grounds it until it dries; one soaked while over a wall stays up until it is clear of it, so it is never set down inside one. While it flies, every move it makes leaves raised barriers and wall pillars out of what is in its way (`inWay`), and on the march it takes the field with no barriers in it (`marchOn(..., over)`, see [The defense night](#the-defense-night)), so walls do not stop it and it never stops to break one. It never passes through the inn's door.
- **Siege** (`siege`, the Bark Ram). `strikeAt` multiplies its damage by `siege` on anything of kind `obstacle`: a barrier, a pillar, the inn's door. People take its plain damage.
- **Menders** (`behavior: 'mender'`, the Balm Toad). It keeps back like a spitter. Its strike, `mendRound`, gives `mends` HP to every other living monster of its side within its `radius` (`actor-healed` for each, then `monster-mended`). With nobody to face it still winds up and croaks whenever a monster near it is hurt (`hurtNear`). Its damage is 0 and its tag `heal`.

**Bosses.** A row with `boss` leads a raid (the Briar Mother, the Slag Golem). It has several attacks, its `moves`, each a full set of attack numbers (`Move`: behavior, damage, tag, range, radius, wind-up, strike, recover), and `order`, the indexes of its moves taken in turn and round again. Whenever it is free to attack and has none picked, `pickMove` sets `brain.move` to the next in its order, passing over a call it may not make; until that attack's recovery is over (or a stagger cancels it) `attackOf(row, move)` gives its row with the move's numbers in place, and everything that reads a monster's attack (the state machine, the warning ring, the dev boxes, the bot) reads it through that. `brain.made` counts its attacks. A boss chasing somebody it cannot catch for `MONSTER.chase` steps (170) takes its next move if that reaches from where it stands (the Slag Golem's hurl), and otherwise turns back to its road for a while (`blind`), so it cannot be led round the town all night. It stands its ground rather than backing off like a spitter. A boss stands on ground no bigger than an ordinary monster's (`boss.feet`, so it fits every road the march field finds; `tests/defense.ts` checks it) and is hit on a bigger `body` (`hurtBox` in `actors.ts` reads `Actor.body`). A push never moves it, and its health and marks are on the night's panel, not over its head.

- **Callers.** A move with `behavior: 'caller'` and `calls` (the Briar Mother's `call`) stands `count` of the `calls.monster` row up beside the boss at its strike (`call`), each with the id `<boss id>:c<n>`, marching like the boss on a defense night; each reports `monster-arrived` with the gate `called`, then `monster-called` lists them. `mayCall` allows a call only while the called still alive plus `count` stay within `calls.most`, and the boss's calls so far plus `count` within `calls.total`: the Briar Mother calls two at a time, at most four alive and four in all. The called are not on the night's own list (`Night.out`), so they are not in its count of kills and the night does not wait for them: once the raid's own monsters are down, any still standing run off with `monster-fled` like the rest.
- **Boulders.** A boss's spitter move (the Slag Golem's hurl) throws a glob that carries its `move`, so it lands with the move's numbers, a wider ring and a boulder's look and sound (`spit-landed` with its `radius`).

```mermaid
stateDiagram-v2
  state "Free: no move picked (brain.move absent)" as free
  state "Picked: brain.move set, attackOf gives its numbers" as picked
  [*] --> free
  free --> picked: pickMove picks the next in order<br/>(a call it may not make is passed over)
  picked --> windup: target within the move's range
  picked --> picked: chased 170 steps, a move that reaches from here
  picked --> free: chased 170 steps and none reaches,<br/>back to its road a while
  windup --> strike: monster-windup, then monster-strike (move)
  strike --> recover
  recover --> free: made + 1
  windup --> free: staggered (the move is dropped)
```

## The defense night

`src/game/defense.ts` and its parts in `src/game/defense/`, with the tables `data/wards.ts` and `data/waves.ts`. Decided in the design: a defense night comes every third day (see [The day loop](#the-day-loop)), it is lost when monsters break into the inn, the villagers shelter there, there are three defenses (a damage trap, a slowing ward, a barrier that blocks a path), the day of a night shows signs of it. That the first night is day 4 is Claude's reading of "every third day" and not yet confirmed. Everything else here is a placeholder Claude picked, marked as such below.

`world.defense` holds the defenses standing (`placed`), the night in progress (`night`, null on every other step), the villagers inside the inn (`sheltered`, their actors taken off the map), the last night's day and result, and which signs of the night today has shown (`omens`). `stepDefense` runs before the villagers and the monsters each step.

```mermaid
flowchart TD
  d3["Day 3, first step<br/>defenses-unlocked"] --> prep["From then on: the mage makes defenses on the bag's Craft tab (intent.act make)<br/>and sets them down from the hotbar (intent.cast with one in hand)"]
  prep --> bell["A defense day (4, 7, 10 ...), 6 PM: bell-rang<br/>villagers walk to the inn and go in"]
  bell --> dusk["9 PM: night-started<br/>mage brought to town, exits shut,<br/>the inn's door becomes an actor, barriers rise"]
  dusk --> waves["The day's raid, wave by wave by the clock<br/>monsters walk in at the four gates and march on the inn,<br/>the boss with the last wave"]
  waves --> won{"all waves in and none left,<br/>or 12:40 AM reached with the boss beaten?<br/>(while the boss stands the clock waits at 12:39)"}
  waves --> lost{"the door at zero HP?"}
  won -- yes --> w["won: reward, a heart from everyone,<br/>monsters left run off"]
  lost -- yes --> l["lost: everyone inside is hurt (some die),<br/>a quarter of the gold is taken"]
  w --> over["night-ended, then four seconds later<br/>endDay('defended' or 'overrun'): the next morning, mage in the tower"]
  l --> over
```

**Defenses.** A defense is a row of `data/wards.ts`, an item of the same id in `data/items.ts`, and once set down a `Placed` record: where it is and how many firings it has left. Each takes up a square of ground 2 by 2 tiles (`feetOf`; a 4 by 4 square was tried and fits almost nowhere between the props that line the town's roads). A defense is an ordinary item. The bag screen's Craft tab (`scenes/overlays/craft.ts`, from day 3; C opens the bag on it) asks through `intent.act`, like the store: `{ kind: 'make', ward }` turns its cost in materials into the item, which goes in the pack and onto the hotbar. With the item in hand the action key sets one down (`{ kind: 'place', ward }` does the same for scripts): snapped to the tile grid (`placeSpot`: the block of whole tiles that starts at the tile next to the one he stands on, the way he faces, lined up with the nearest tile edge across that), and the item leaves the pack. While one is in hand the play scene draws the square it would take, pale where it can go and red where it cannot. The interact key picks up the nearest one whose ground is within 28 pixels when it reaches nothing else (`pickUpDefense`, after `stepInteract`; `{ kind: 'lift' }` does the same for scripts), and it goes back in the pack if it has never fired. `makeRefusal` and `placeRefusal` say why not: `locked`, `far` (not in the town), `busy`, `full` (ten stand already), `items` (materials to make, or none made to place), or `spot` (the whole square must be clear ground, off water, exits and the inn's doorstep, and clear of other defenses). Placing one within 240 pixels of a gate notes the deed Old Fen's request waits for.

| Defense | What it does |
| --- | --- |
| Ember trap | A rune ring on the ground. When a monster is within 30 pixels of its middle it lands its effect on every monster within 52, through `landEffect`, then rests 50 steps. Three bursts and it is gone |
| Frost ward | A cluster of standing crystals. Once a second it lands a `slow` effect on every monster within 88 pixels that is up to something (a monster dozing where it lives does not wake it). Thirty pulses. An earth spell on its ground makes a mud moat (below) |
| Root barrier | Nothing but a square patch of sprouts until dusk on the defense night, when it rises as an `obstacle` actor on the town's side with 90 HP, a thicket 2 by 2 tiles. Two side by side close a road. Monsters strike it like anything else, and a heal that reaches it mends it. Unbroken ones sink back in the morning and rise again next time. It blocks the mage, but his shots fly over it |

Traps and wards work on any day, on any monster in the town.

**Mud moats.** The design's "spells react with wards" (`defense/moat.ts`). After the step's spells have gone off, `stepMoats` (called from `stepDefense`) reads this step's `spell-cast` events of the town's side that came down on a patch (`at`: a spray's, ring's or wall's) and its `shot-burst` events, and for each spell with an earth effect that reacts (Magma's earth is `react: false`, so not Magma) whose patch reaches within `MOAT.ground` (40 pixels) of a frost ward's middle, that ward's ground turns to mud: `Placed.mud` is set to `MOAT.steps` (20 s), or topped up by as much again to at most twice that, and `moat-made` is reported. Only the frost ward muddies (`muddies`). While a ward has mud, once a second (`MOAT.every`) every monster of the wild within `MOAT.reach` (56 pixels: its ground and about a tile round it) is made Muddy through `mire` in `states.ts` (Muddy from nothing or from Wet, a Burning one smothered, one already Muddy kept topped up to a full Muddy; a Baked one is left), in the ward's name; fire on it then Bakes it stuck as usual. Its own water pulse still slows but lands with `react: false` while it has mud, so it does not wash the mud off the monsters standing in it. The mud counts down whether or not the mage is in town, and when it runs out `mud` is deleted and `moat-dried` is reported. It is saved with the ward, and goes with it when it is spent or taken back. Every number is a placeholder. The scene holds the steady look `moat-mud` (a band of dark mud from the ward's ground out to the moat's edge, bubbling and glinting) on each ward with mud (`moatFx` in `defenseView.ts`), plays `moat-churn` and `moat-dry` as bursts and sounds.

```mermaid
flowchart LR
  cast["an earth spell of the town's side<br/>(spell-cast 'at' patch, or a bolt's shot-burst)"] --> near{"within MOAT.ground<br/>of a frost ward's middle?"}
  near -- yes --> mud["Placed.mud = 20 s (topped up, at most 40 s)<br/>moat-made"]
  mud --> tick["once a second: every wild monster<br/>within MOAT.reach: mire() makes it Muddy"]
  mud --> pulse["the ward's water pulse lands react: false<br/>(still slows)"]
  mud --> dry["counts down to 0: moat-dried"]
```

**The way to the inn.** Monsters of the night do not chase by line of sight; they follow a flow field. `buildField` runs Dijkstra outward from the inn's doorstep over half-tile cells (cells where a monster could not stand are closed) and stores each cell's walking distance. A cell under a raised barrier, or under a pillar of a wall spell the mage raised in the town (`raisedBarriers`), stays open but costs forty cells more, so the field leads round a barrier when there is a way round within about twenty tiles, and through it when there is none. `wayToInn(world, x, y, over)` is the neighbouring cell with the smallest distance (from a spot between cells, the nearest cell that has a way), and says when a barrier stands on it. With `over` (a flier in the air) it reads the field built with no barriers at all. Fields are cached by the set of barriers standing and are never saved. `tests/defense.ts` walks every monster row alone from every gate and checks it reaches the inn's door.

```mermaid
flowchart LR
  idle["A marching monster with nobody to fight<br/>marchOn()"] --> near{"someone on the town's side<br/>within half its notice distance,<br/>with no raised barrier between (crosses)?"}
  near -- yes --> fight["fight them<br/>(gives up after 50 steps if it cannot get at them)"]
  near -- no --> door{"the inn's door in reach?"}
  door -- yes --> siege["strike the door<br/>(siege: times its siege)"]
  door -- no --> fly{"flying?<br/>(a dry Dusk Moth)"}
  fly -- yes --> over["wayToInn over: the field with no barriers,<br/>walk over walls and pillars"]
  fly -- no --> way["wayToInn"]
  way -- "open ground" --> walk["walk to the next cell<br/>(sidestep someone in the way)"]
  way -- "a barrier's cell" --> wall["strike that barrier<br/>(siege: times its siege)"]
```

A monster of the night does not turn aside for someone on the far side of a raised barrier or a wall spell's pillars: `crosses(from, to, wall)` says whether the straight line between two points runs through a barrier's ground, and `marchOn` passes over anyone that line from the monster runs through a barrier for (a flier, which goes over barriers, does not). It keeps to its road, and breaks the barrier if the barrier is on that road. A brain with `march` set gets these rules in `monsters.ts` in place of the leash and the walk home; the rest of the state machine (notice, approach, wind-up, strike, recover, stagger) is the same, so the mage can fight, dodge and interrupt them as in the forest. A chaser's dash at the door that other monsters stood in the way of still lands, so a crowd at the door all count.

**The evening.** At 6 PM on a defense day the bell rings and `stepVillagers` hands the villagers over (`sheltering`): `stepShelter` walks each one along the same flow field to the inn's door and takes them off the map into `sheltered`. While the mage is not in the town they go in at once. The bed refuses sleep all that day (`nightAhead`); before 6 PM it offers a rest until the bell instead (see [The day loop](#the-day-loop)).

**The night.** At 9 PM `beginNight` brings the mage to the town if he is elsewhere, puts anyone still outside into the inn, adds the inn's door as an `obstacle` actor on the town's side with 1000 HP (`DEFENSE.innHp`) just inside the doorway, and raises the barriers. `stepExits` lets nobody leave while a night is on. `stepNight` then sends the rows of the day's raid by the clock, which runs at the night's slower pace (see [The day loop](#the-day-loop)): each row's monsters walk in one by one at its gate, 45 steps apart, at the row's share of their health (`WaveRow.hp`). When the raid's boss walks in, `night.boss` holds its id and `boss-arrived` is reported; when it is gone, `boss-fell`. The night is won when every wave has arrived and no monster it sent is left, or at 12:40 AM with the door still standing and the boss beaten. While the boss stands, the clock does not pass 12:39 (`clockHeld` in `defense/state.ts`, read by `stepTime`), so a boss cannot be waited out: the night goes on until it falls or the door does. It is lost the moment the door reaches zero HP. Four seconds after it is decided, `endNight` clears the night's actors, lets the living villagers out and calls `endDay`, so the next morning starts like any other (and is saved).

**Raids.** Decided by Wes (2026-12-19): the beach's and the mine's monsters raid the town too, with monsters made for the raids, a boss leads every raid, the first included, and the groups of a wave come in at several gates. `data/waves.ts` holds it. `GATES` are the town's four ways out: east (the forest road), south (the beach), north (the mountain and its mine) and west (the hill). A `Raid` is an id and its `WaveRow`s (wave, minutes after 9 PM, gate, monster, count, and `hp`, a share of the row's health). `raidOf(day)` gives a defense day's raid: `FIRST_RAID` on the first night, then the `RAIDS` in turn (`deep`, `briar`, `dusk` on days 7, 10 and 13), then round again, harder each time round: a group of two or more grows by one, and the boss's health by `ROUND_BOSS_HP` (30 percent). The same day always gives the same raid object. `wavesOf(day)` is its rows, `waveCount(day)` its waves, `bossOf(day)` its boss's row and `castOf(day)` each kind of monster in it once, in the order they first come. `tests/defense.ts` checks the shape every raid keeps: every wave comes in at two gates or more, there is one boss, alone in its row and in the last wave, each raid has three kinds of monster or more and is weak to three elements or more, no element is the answer to more than 60 percent of it, every monster row comes on some night, and the first raid is less than half the size of the next.

```mermaid
flowchart TD
  day["a defense day"] --> n{"nightNumber(day)"}
  n -- "1 (day 4)" --> first["FIRST_RAID (first)"]
  n -- "2, 3, 4 (days 7, 10, 13)" --> raids["RAIDS in turn:<br/>deep, briar, dusk"]
  n -- "5 and on" --> round["the same three again, round r:<br/>groups of 2 or more + r,<br/>boss health x (1 + 0.3 r)"]
  first --> rows["wavesOf(day): the raid's rows"]
  raids --> rows
  round --> rows
  rows --> step["stepNight: each row due by minutes after 9 PM<br/>queues its monsters (with its hp share)"]
  step --> gates["one by one, 45 steps apart,<br/>at its gate: east, south, north or west"]
  gates --> arrived["monster-arrived<br/>(and boss-arrived for the boss)"]
```

| Raid | Day | Waves | Monsters, the boss among them | Boss | Gates |
| --- | --- | --- | --- | --- | --- |
| `first` | 4 | 3 | 10: 7 Bramble Imps, a Dusk Moth, a Capling | the Briar Mother at half her health (wave 3, east) | two or three a wave, all four over the night |
| `deep` | 7 | 5 | 23: 11 Rubble Mites, 4 Drip Slimes, 3 Shell Crabs, 3 Bark Rams, a Balm Toad | the Slag Golem (wave 5, north) | two to four a wave, the north and south most |
| `briar` | 10 | 5 | 26: 11 Bramble Imps, 7 Dusk Moths, 3 Caplings, 2 Balm Toads, a Lantern Shade, a Bark Ram | the Briar Mother in full (wave 5, east) | two to four a wave |
| `dusk` | 13 | 5 | 28: 8 Dusk Moths, 4 Rubble Mites, 4 Bramble Imps, 2 each of Lantern Shades, Drip Slimes, Bark Rams, Balm Toads and Caplings, a Shell Crab | the Slag Golem at 1.2 times its health (wave 5, west) | two to four a wave, all four in waves 2, 4 and 5 |

The first raid's groups come 6, 8, 45, 48, 90 and 94 minutes after 9 PM; the later raids' at 6, 8, 40, 43, 80, 84, 120, 124, 150 and 154, with the boss at 150. The exact rows are in `data/waves.ts`.

A save in the middle of the night holds all of it: the night's counters are in `world.defense.night`, and the door, the barriers and the monsters are ordinary actors with ordinary brains.

On screen (`scenes/defenseView.ts`): the trap's rune and a sleeping barrier's sprouts lie on the ground, the square a defense in hand would take is drawn over them, wards and raised barriers are sorted with the characters, a slowed monster wears frost, and a panel at the top of the screen shows the hours until dusk on the day and the inn's health bar and the wave (of `waveCount(day)`) on the night. On the night a tab at the panel's left shows an arrow for each gate the wave now on comes by (the first wave's before it starts; `gate_n`, `gate_e`, `gate_s`, `gate_w` in the UI kit, north pointing up). While the boss stands, its bar hangs under the panel (`drawBossBar`): the horned skull (`icon_boss`), its name, its health, and at the right the gold chevrons (`mark_weak`) over the pip of the element it is weak to and the grey shield (`mark_resist`) over the pips of those it resists. The toasts move down out of its way (`BOSS_BAR_H`). A monster a boss calls rises in the `call-rise` burst instead of the gate's smoke; a boss walking in plays `boss-arrive` and kicks the screen, its slam or stomp landing plays `boss-slam`, its boulder breaking `boulder-break`, its fall `boss-fall`, its call `boss-call`; a Balm Toad's croak plays `mend-pulse` and each monster it mended `mend-motes` (`hitFeelView.ts`, `worldRecipes.ts`). The day summary has its own lines for a night held and a night lost. The sprites are laid out by `assets/defenses/defenses.json` and built by `scripts/defenseart.py`.

Decided by Wes (2026-12-15): the reward for winning (150 gold, 60 XP and 100 friendship points with every villager inside; the smaller reward of the first night is a placeholder, below), what losing costs (20 HP to each villager inside, so one already badly hurt dies, and a quarter of the mage's gold), and that a knockout on the night loses it: the moment the mage goes down the door is broken and the night is lost as above. He lies where he fell until the morning after, which settles him.

Placeholders, none of them decided: every cost, charge, radius and HP in `wards.ts` (only that the root barrier is built of wood is decided, see [Wood cutting](#wood-cutting)); which monsters come in which raid, how many, when and at which gates, the raids' order and how they grow each time round, where the four gates stand; every number of the raiders and the bosses (health, damage, `siege`, `mends`, the calls' caps, the boss's order of moves and its health on each night), which element each monster resists, `WEAK_BITE` and `GREAT_BITE`; the clock held for a boss; the bell at 6 PM, dusk at 9 PM and the end at 12:40 AM; the inn's 1000 HP; ten defenses at once; the 2 by 2 tile size of all three; the first night's smaller reward (60 gold and 30 XP, `DEFENSE.firstReward`, `nightReward`); the defenses unlocking on day 3, the day before the first night; resting until 6 PM filling health and mana; the mage being fetched to the town at dusk; the C key. Monsters appear at the gates in a puff of smoke; they do not walk in from off the map.

All of these numbers are Claude's picks, tuned against the week bot only (`npm run week`, seed 1, see [Verification tools](#verification-tools)); no person has played these nights. On day 4 (`first`), of eight bot players who prepare (`--hands` 0 to 7) all 8 hold the inn, with 694 to 1000 of the door's 1000 HP left, and of the eight who do not (`--lazy`) 6 hold it. On day 7 (`deep`) all 8 prepared players hold it with 623 to 986 left, and 4 of the 8 unprepared ones, with 194 to 645 left when they do. `briar` and `dusk` have only been played on day 7 as stand-ins (swapped in by a scratch script), not on their own days 10 and 13 by a player ten days in: `briar` held for 6 of 8 prepared players and 1 of 8 unprepared, `dusk` for 7 of 8 prepared and 4 of 8 unprepared. The bot's fights swing widely from one player to the next, so these say the nights are winnable and that preparing matters, not that they are balanced.

### The signs of the night

A defense day shows three signs of its night, each once. The rules only say when: `stepOmens` in `defense.ts` runs on every step of a day whose night is still to come and reports `night-omen` (the day, which night it is, and the omen) the first time each moment comes. `world.defense.omens` keeps the day and the omens shown so far, so a save made after one does not show it again. The play scene (`PlayScene.omen`) shows them, with words from the script that `omenCard(omen, day)` in `data/story.ts` picks: `card.omen-first` on the first night's morning and `card.omen` on every later one, and for the two looks at the gate the page of that day's raid, `card.scout-<raid id>` and `card.dusk-<raid id>` (`first`, `deep`, `briar`, `dusk`). Each dusk page says, in the story's words, what leads the raid and what hurts it.

```mermaid
flowchart TD
  wake["Morning, first step: night-omen morning<br/>a page of lines over the darkened room (StoryCardOverlay),<br/>read after the day's summary"] --> town["The first time he stands in the town before 6 PM:<br/>night-omen scout<br/>a cutscene: the view slides to the east gate,<br/>scouts of the raid watch, then run off"]
  town --> rest["Optional: lie down at the bed,<br/>the clock jumps to 6 PM (rested)"]
  town --> bell["6 PM: bell-rang, the villagers go to the inn"]
  rest --> bell
  bell --> dusk["In town once the bell has rung: night-omen dusk<br/>a cutscene: the gate again, one of each kind<br/>of the raid waiting, its boss behind them"]
  dusk --> night["9 PM: night-started"]
```

- **Morning.** Reported on the day's first step. The play scene puts a `StoryCardOverlay` with its lines under the day summary (`OverlayStack.pushUnder`), so it is read after the summary closes.
- **Scout.** Reported the first time the mage is in the town and on his feet before 6 PM.
- **Dusk.** Reported once the bell has rung and the mage is in the town (he is brought there at 9 PM if he is elsewhere).

The scout and dusk are shown with `overlays/cutscene.ts` (`CutsceneOverlay`). Black bars close in, the view slides from the mage to the east gate, the lines show under it one at a time (the interact key or a tap moves on, and each goes on by itself after a few seconds), any scouts run off east, and the view slides back. The cancel key cuts it short and slides back at once. Like any overlay it holds the World still meanwhile. While it runs `PlayScene.cut` takes over the camera and holds the monsters seen at the gate: stand-in actors made for the cutscene, drawn with the rest of the area and not in the World, gone when it closes. The HUD is hidden while a cutscene runs. Who stands at the gate comes from the day's raid (`castOf(day)` less its boss, `bossOf(day)`): on the first night one scout, the raid's first kind (a Bramble Imp), and three monsters at dusk; on later nights three scouts of the raid's first two kinds, and six at dusk, its kinds in turn. At dusk the boss stands behind them. Where they stand, the timings and the look of the bars are placeholders.

## The story and the first week

`src/game/story.ts` and the table `src/game/data/story.ts`. The table says what each beat points at; its words (the cards, the speeches, each beat's goal and hints, `LANTERN_GOALS` and the names the naming screen offers) come from the script (see [The script](#the-script)). The story is a string of beats. One beat is current at a time (`world.story.beat`): it shows as the quest tracker's line (unless the player follows a request instead, see [The quest tracker and the quest log](#the-quest-tracker-and-the-quest-log)) with a marker over what it points at, and it ends when the thing it asks for happens. A beat never locks anything. Every one can be ignored, and a night clears whatever is left of the day's.

Only a world made by `newGame()` is guided, which is what the title screen's New game starts. A plain `newWorld()` has `story.guided` false: the town is already named, both rune slots are open and nothing in this section runs. Tests, `npm run sim` and the dev hook's `reset` use the plain world, so they start on the square as before.

The story changes the game in three ways. The mage starts a new game at noon on day 1, at the bottom of the south road, with all four runes and one rune slot (the second is the skill tree's first skill, see [Levels and the skill tree](#levels-and-the-skill-tree)). The mage names the town (`world.story.town`, read with `townName`). And during the arrival two villagers walk ahead of him along `PATHS`: Maren from the road to the square, Wick along the west lane to the sign for the tower's hill.

```mermaid
flowchart TD
  ng["newGame: noon, the south road, four runes in one slot,<br/>Maren waiting up the road"] --> walk["the mage walks in by himself<br/>(storyIntent, ARRIVE_STEPS)"]
  walk --> arrive["arrive: talk to Maren"]
  arrive -- "storyTalk: her welcome" --> name["name: the naming screen<br/>(Act 'name', town-named)"]
  name --> fm["follow-maren: she leads to the square"]
  fm -- "she is at her day spot<br/>and he is beside her" --> meet["meet: talk to all five"]
  meet --> lan["lantern: Wick's request,<br/>the first spell"]
  lan -- "Wick's thanks" --> fw["follow-wick: he leads down the lane"]
  lan -- "no request or no Wick" --> tw
  fw -- "end of the lane, or the mage went on ahead" --> tw["tower: up the hill and in"]
  tw -- "inside: story-card 'home'" --> home["home: the bed"]
  home -- "day-started" --> days
  arrive & name & fm & meet & lan & fw & tw -. "a night passes: the arrival is over,<br/>the town keeps the name it has" .-> days
  days["days 2 to 7: DAYS lists each day's beats in order.<br/>2 board. 3 Fen's warning, forest, gather, make a defense.<br/>4 set one down, the first night. 5 bench, brew.<br/>6 set one down. 7 the second night"]
```

- **The step.** `storyIntent` swaps the keys for a walk north while a new game's walk into town lasts. `stepStory` runs right after the clock: it notices a new day (drops what is left, starts the day's first beat that still means something), takes the name the naming screen sent as `intent.act`, and moves the villager who is leading. `storyTalk` is called by `stepTalk` before a villager picks a line of their own. `storyAfter` runs after everything it watches and ends the current beat from the step's events (`gathered`, `repaired`, `defense-placed`, a `talk` and so on). It also keeps the tally the week's page shows, guided or not. The beats of a night (`AGAIN`: `place`, set a defense down, and `ready`, be there when it falls) come round with each night: every morning they are taken off the list of beats that are over, so day 6 asks for a defense again after day 4.
- **Leading.** `world.story.lead` names a path and the point the villager is walking to. `leading(world, id)` (in `villagers.ts`, which reads the path's villager from `PATHS`) tells `stepVillagers` to leave them alone meanwhile. A leader walks at `LEAD.speed`, stands and looks back when the mage is more than `LEAD.wait` behind, never steps into him, and at the end waits for him to come within `LEAD.near`. With the mage in another area the leader is simply put at the end of the walk. Maren's path ends on her day spot and Wick's starts on his (he walks back along it), so each is on their own route when released; `tests/story.ts` checks that and that every leg is clear.
- **Talking.** A story line is an ordinary `talk` event with `more`, the pages after the first, which the talk box reads one after another. A villager who speaks unasked (Maren once the town is named, at the square; Wick at the end of the lane) is the same event pushed by the story. Wick's thanks for the lantern has his offer to show the way added to it as one more page.
- **The name.** `cleanName` keeps letters, spaces, apostrophes and hyphens, a capital first, 2 to 14 long. The town is named once, in the `name` beat; a mage who sleeps before then leaves it `DEFAULT_TOWN`.
- **What the screen reads.** `objective(world)` gives the beat's line, its hint and the spots to mark (several while he is meeting the villagers). `wayTo(world, spot)` turns a spot in another area into the exit that starts the shortest way there. `scenes/questView.ts` shows the line in the quest tracker, and the quest log shows it with its hint. `scenes/storyView.ts` draws a gold marker bobbing over each spot and, when none is on screen, an arrow at the edge of the screen toward the nearest. `{n}` and `{of}` in the goal of `meet` become the count of villagers met (`fill`). `[action]` in a line becomes the key the player has set for it (`objectiveText` in `storyView.ts`, through `hintFor`), and a touch screen gets its own wording.
- **Pages.** The play scene opens `overlays/card.ts` over black before a new game's first step (`CARDS.opening`) and on the `story-card` event as he first steps into the tower. While the beat is `name` and no overlay is open it puts up `overlays/nameTown.ts`, so a save made at that moment asks again on loading. The name can be typed, or picked from `TOWN_NAMES` with the arrows, which is how a touch screen does it.
- **The end of the week.** The day summary of a night that closes a week (`closesWeek`: day 7, 14 and so on, not the night of day 4 or 10) is followed by `overlays/weekSummary.ts`: requests done, hearts, spells found, monsters beaten and gold earned, and how the night went. The days go on after it.

![A new game: the mage on the south road with Maren waiting, the beat's line at the top and the marker over her](media/story.png)

Placeholders: every line of text in the script and who says it, the hour and the road he arrives by, both paths, the suggested names, the hints, and the week page's rows. Events: `story-beat`, `town-named`, `story-card`.

## The quest tracker and the quest log

`src/scenes/questView.ts` and the log half of `src/scenes/overlays/requests.ts`, with one field in the rules: `world.requests.tracked`. Decided by Wes (2026-12-17): the play screen shows one quest at a time, with no line of instructions at the top of the screen. How to do a story goal is written only in the quest log.

```mermaid
flowchart LR
  log["Quest log (R)<br/>QuestLogOverlay: confirm, a second tap<br/>or the follow button follows the picked quest"] -- "id ('' for the story)<br/>queued by the play scene" --> intent["intent.track"]
  intent --> rules["stepRequests:<br/>requests.tracked = that request if taken and open,<br/>null for the story or the one already followed<br/>(quest-tracked)"]
  ends["a request ends<br/>(done, spoiled, ran out, closed)"] --> null["requests.tracked = null"]
  rules --> cur["currentQuest(world)"]
  null --> cur
  cur --> pick{"which quest?"}
  pick -- "a request is followed" --> req["that request: pin, title, n/of"]
  pick -- "else a story goal today" --> story["objective(): gold marker, goal"]
  pick -- "else" --> first["the first request taken"]
  req --> panel["panel under the clock"]
  story --> panel
  first --> panel
  done["QuestTracker.update after each step:<br/>the quest on show paid out, or the story's beat<br/>moved on within the day"] -- "seal, faded out over 2 s;<br/>a story goal rings request-done" --> panel
```

- **One quest.** `currentQuest(world)` is the request the player follows, or else the story's current goal (`objective`, see [The story and the first week](#the-story-and-the-first-week)), or else, with no goal today or in a plain world, the first request taken. A request with several parts shows `done/of`. The panel sits under the clock, right-aligned and as wide as its line, with the story's gold marker, or a pin for a request.
- **Following a request.** `world.requests.tracked` is the id of the request followed, or null for the story. The quest log hands a choice to the play scene, which presses it as `intent.track` on the next step, as the board does with `intent.take`; `stepRequests` checks it (only a taken, open request can be followed; choosing the one followed, or the story, goes back to null) and reports `quest-tracked`. A request that ends goes back to null in `end`. The log keeps its own copy of the choice until the World has heard of it, and `currentQuest(world, tracked)` answers for that copy.
- **A quest just done.** `QuestTracker` belongs to the play scene and is not saved, like the toasts. After each step it compares the quest on show with the one before: a request whose `request-done` came this step, or a story beat that moved on within the same day, stays on the panel with a seal and muted words for two seconds, fading over the last part. A story goal done is heard as `request-done` (the request's own event already plays it for a request). A goal that the night cleared, and a request that ran out or was spoiled, just goes.
- **The quest log.** `logEntries(world)` lists the story's goal first with its how-to line (`objectiveText`, the touch form on a touch screen), then the requests taken, then those that have ended. The quest on show in the tracker has the gold marker beside it. Decided by Wes (2026-12-18): the log uses icons and numbers wherever they say it as well as words, and text only for what is best as text (a quest's title, the villager's note, the story's goal and how-to). So a request's side shows the face of who asked (their standing frame in the portrait frame), a moon with the days left (red on the last day; a quest ending today also has the moon at the end of its row in the list), the note, the ways to do it as a row of icons (`questWays(goal)`: a rune tile for a spell's tag, healing as water and earth, a thing to bring as its icon, a monster to beat as its picture, `×n` for a part asked n times, `+` between the parts of one way and `/` between ways; a prop's `stage` goal shows the tag named by its `by`), a bar with `done/of`, and the reward as icons with numbers (gold, the things given, hearts). An ended quest shows a seal (done) or an empty heart in place of the moon. The header has an X button that closes the log and the side a button with the gold marker that follows the quest; with a keyboard each has a keycap with its key (Esc, the use key) on its corner, and there is no written hint. The list shows ten quests at a time; a longer one scrolls (`top` is the first shown) and has a thin bar down its right side. The keys move the choice and the list follows it, the mouse wheel scrolls it, and a finger or the mouse pressed on the list and slid up or down more than `SLIDE` (5) pixels drags it; a press let go without sliding is a tap on a quest, which picks it (or follows it, if it was picked).

## The script

`script/script.json` holds the words of the story, the villagers' talk, the requests, the grimoire's hints, and the labels of the naming screen and the end-of-week page: one entry per id, each a list of lines. [SCRIPT.md](SCRIPT.md) is the guide for whoever writes them: every family of entries, the room each has, and the editor page.

```mermaid
flowchart LR
  file["script/script.json"] --> reader["game/script.ts<br/>lines, line, maybe, fill, withTown"]
  reader --> tables["data/story.ts, villagers.ts,<br/>requests.ts, spells.ts"]
  tables --> rules["Rules: stepTalk and story.ts<br/>fill in the town's name and counts"]
  reader --> scenes["Scenes: naming screen, week page,<br/>toasts, the week button"]
  tables --> cat["dev/scriptCatalogue.ts<br/>scriptCatalogue, checkScript"]
  cat --> check["tests/script.ts<br/>npm run script:check"]
  file --> check
  file -- "npm run script:push" --> out[".scriptsync/<br/>documents and manifest.json"]
  out -- "sent by Claude with the artifact database tools" --> db["The editor page's database<br/>collection script: lines, game, the catalogue row"]
  db <--> page["Script editor page<br/>dist-editor/index.html, built from<br/>script/editor/index.html and dev/scriptPreview.ts"]
  db -- "listed by Claude to a file" --> listing["A listing"]
  listing -- "npm run script:pull" --> file
```

**Reading it.** `src/game/script.ts` imports the file. `lines(id)` gives every line of an entry and `line(id)` its first; both throw if the entry is missing, and `line` also if it is empty. `maybe(id)` gives the first line or nothing, for a hint that may be left empty. `fill(text, values)` puts values in place of the words in braces and leaves a word it has no value for as it is; `withTown` fills `{town}`.

**Who reads it.** The tables read their words as they load: `data/story.ts` (the cards, the speeches, each beat's goal, hint and touch line, `LANTERN_GOALS`, `TOWN_NAMES`), `data/villagers.ts`, `data/requests.ts` (`worded`) and `data/spells.ts` (the hints). The rules then use the rows as before. `stepTalk` fills `{town}` into any line a villager says, and `story.ts` fills it into a speech's pages and the count into the goal of `meet`. Scenes read their labels: `overlays/nameTown.ts` (`screen.name.*`), `overlays/weekSummary.ts` (`screen.week.*`, `week.won`, `week.lost`), `toasts.ts` (`toast.named`) and `play.ts` (`screen.week.open`, the button on a defense night's day summary). `storyView.ts` turns `[action]` in a beat's hint into the key set for it.

Not every word is in the script yet. The names of villagers, items, spells and runes, the bag's and the grimoire's descriptions, most toasts and the menus' labels are still written in the code.

**The catalogue and the check.** `src/dev/scriptCatalogue.ts` works out from the tables every entry the game reads, so a new villager, request, spell or beat brings its entries with it. Each entry has a section and a group for the editor, a label, who says it, a note on when it shows, the most characters a line may have (`max`), the fewest and most lines (`min`, `most`) and the fill-in words it may use (`tokens`). `checkScript(script)` returns what is wrong as sentences: an entry missing or unknown, too few or too many lines, a line empty, with a space at either end or too long, a fill-in word the game does not fill there, a town name too short or offered twice. `shownLength` counts `{town}` as the longest name, 14 letters.

**The editor page and the sync.** The script editor (`script/editor/index.html`, built with its previews into `dist-editor/index.html`) is published as a claude.ai artifact page, [https://claude.ai/artifact/ADwgRXjStxjck944K94yEf](https://claude.ai/artifact/ADwgRXjStxjck944K94yEf). It keeps one document per entry in the page's own database, collection `script`, at `script/<entry id>`: `lines` (what the page shows and anyone may change), `game` (what the file held at the last push) and the entry's catalogue row with its `order`. An entry whose `lines` differ from its `game` is edited on the page and not in the game yet. `src/dev/scriptSync.ts` holds the rules, pure; `scripts/scriptsync.ts` reads and writes the files and never talks to the page, so Claude carries the documents both ways with its artifact database tools.

- `pull(script, held)` takes each page edit into the file, except when the file's own lines changed since the last push (somebody has to choose), when the game has no such entry, or when the lines would add a problem. Those stay on the page, each with the reason.
- `push(script, held)` gives the writes that bring the page up to the file. An entry with an edit on the page keeps it, and only its `game` and catalogue row move; every other entry shows the file's lines; documents for entries the game no longer has are removed. With no listing it writes a whole document per entry, for an empty page. `script:push` refuses a file with problems, writes each document to `.scriptsync/docs/<id>.json` and lists them in `.scriptsync/manifest.json`, at most fifty to a call, with the removals. `.scriptsync/` is not committed.
- `readListing` reads a listing of the collection, one JSON object a line with `id`, `data` and `version`, and skips anything else. `scriptText` writes the file the same way every time, so a pull changes only the lines it takes.

**The editor's previews.** Each group of entries on the editor page has a stage: a canvas that shows one entry as the game draws it, with the words the page holds now. `src/dev/scriptPreview.ts` draws it with the game's own screens on a 640 by 384 copy of the game's screen: `TalkOverlay`, `StoryCardOverlay`, the quest tracker through `drawQuest` and `drawQuestText` (a goal) and `QuestLogOverlay` (its how-to line), `BoardOverlay`, `QuestLogOverlay` (a request), `GrimoireOverlay`, `NameTownOverlay` and the naming toast, `DaySummaryOverlay` (for its week button) and `WeekSummaryOverlay`. Which screen an entry gets, with what world, is `sceneFor`; [SCRIPT.md](SCRIPT.md) lists them. The worlds are built from `newGame` with sample hearts, requests and a tally, and are never stepped.

```mermaid
flowchart LR
  db["The editor page's database"] --> page["script/editor/index.html<br/>one stage a group"]
  page -- "set(id, lines) for every entry, again on each change;<br/>town(name)" --> prev["dev/scriptPreview.ts<br/>window.spellhavenPreview"]
  prev -- "writes the words into" --> copy["its own copy of the script and the tables built from it<br/>TOWN_NAMES, request rows, spell hints, beat rows, LANTERN_GOALS"]
  page -- "stage(canvas).show(id, line, touch, quick)" --> stage["A stage<br/>sceneFor: a screen and a sample world"]
  copy --> stage
  back["script/editor/backdrop-town.png,<br/>backdrop-tower.png"] --> stage
  shots["npm run editor:shots<br/>scripts/editorshots.ts"] -- "from the dev build" --> back
  clock["One clock, 60 steps a second"] --> stage
  page -- "awake(on) as it scrolls in and out of sight" --> stage
```

- The page loads `scriptPreview.ts` as a module and waits for the `spellhaven-preview` event (or finds `window.spellhavenPreview` already there). The object has `set(id, lines)`, `town(name)`, `has(id)` and `stage(canvas)`; a stage has `show(id, { line, touch, quick })`, `replay()`, `awake(on)` and `close()`. If it never comes, after 20 seconds the page hides the stages and is the plain editor.
- `set` writes the lines into the bundle's own copy of `script/script.json`, the object `line()` reads, and into the rows the tables built from it as they loaded (`TOWN_NAMES`, a request's title, note and lines, a spell's hint, a beat's goal, hint and touch line, `LANTERN_GOALS`). These are the page's copies; the game's never change.
- A scene is a list of parts, each an overlay or words drawn on the picture, played in turn with a pause of 40 steps between them, round and round. `quick` puts the words up at once (the page asks for it while a line is being typed, and always for someone who asked for reduced motion). A click on the canvas reaches the overlay as a tap, and keys typed with it focused as the game's menu input, so the naming screen can be typed in.
- One `requestAnimationFrame` clock steps every awake stage at the game's 60 steps a second and draws it at the canvas's size. The page puts a stage to sleep when it scrolls well out of sight (an `IntersectionObserver`); a sleeping stage sets its canvas to nothing and is not stepped. The clock stops while no stage is awake or the page is hidden.
- A scene may show one piece of the game's screen instead of all of it (`crop`): a talk is the talk box alone, with nothing behind it, and `show` hands the page the picture's shape so the canvas is sized to it.
- Only the UI kit, the fonts, the story marker and the villagers' idle frames are bundled, inked by `ink.json` as the game inks them. No audio, no world art: the world is one of two still pictures, `script/editor/backdrop-town.png` and `backdrop-tower.png`, a screen's worth of the town square and of the tower room cut from the dev build's area pictures by `scripts/editorshots.ts`. They are stand-ins for the live world and are taken again when the town's or the tower's art changes. They are not under `assets/`, so the game never ships them.
- The page itself wears the game's UI: its CSS draws the UI kit's panel and button sprites as border images, sets its words in the game's fonts and lays the town's grass strip under everything, and the build inlines those files too (see [SCRIPT.md](SCRIPT.md)).
- `npm run build:editor` packs the page and all of this into `dist-editor/index.html`, which is what is published to the editor's artifact page ([Build and publish](#build-and-publish)). The published page has been checked only through `tests/editorBrowser.ts`, with a stand-in for its database.

## Hit feel and the knockout

Brought over from [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel) (`src/game/hitFeel.ts`, `TUNING.hitStop` and `docs/FX.md` there), with its numbers as starting values. As there, it is split in two: what changes play is a rule in `src/game/hitFeel.ts` and lives in the World; what is only looks is in `src/scenes/hitFeelView.ts` and is never saved.

```mermaid
flowchart TD
  land["landEffect<br/>actor-hurt, actor-died"] --> note["noteHits (end of stepMonsters)<br/>tier and direction per hurt"]
  note --> hit["'hit' event"]
  note -- "the mage dealt or took it" --> pause["feel.stop: hit pause<br/>feel.slow: slow motion after a finishing blow"]
  note -- "mage at zero HP" --> down["knockout: mage-down"]
  pause --> gate["stepHitPause, at the top of the next steps<br/>(only stepCrossing comes before it)<br/>returns null: nothing moves"]
  down --> gate
  hit --> mon["monsters.ts<br/>knockback, stagger, drops"]
  hit --> view["hitFeelView.ts"]
  view --> kick["screen kick and shudder"]
  view --> flash["white flash and recoil of whoever was struck"]
  view --> spark["spark by tag and tier, ground ring"]
  view --> num["damage number<br/>(weak: bigger, gold, chevrons over it;<br/>resisted: smaller, grey, a shield over it)"]
  blocked["landEffect<br/>hit-blocked off a shell"] --> clink["hitFeelView.ts<br/>one shell-clink glint, no number, no pause"]
  timber["stepTimber (timber.ts)<br/>tree-cut, tree-felled"] -- "the mage's own cut:<br/>pauseFor(CUT_TIER or FELL_TIER)" --> pause
  timber --> view
  crash["TimberView: a felled crown lands"] -- "thud()" --> kick
```

| Technique | Rule or look | What it does here |
| --- | --- | --- |
| Hit tiers | Rule (`tierOf`) | 0 light, 1 solid (8 HP or more), 2 big (15 or more, or a kill), 3 a finishing blow (the last monster standing in the area, or the mage's knockout). Everything below follows from the tier |
| Hit pause | Rule (`stepHitPause`) | The world stands still for 3, 6, 10 or 23 steps by tier (Spell VS Steel's 0.045, 0.105, 0.165 and 0.375 seconds). Only hits the mage deals or takes pause it. A hit within 11 steps of the last pause does not pause again unless it is a finishing blow, so a flurry does not stutter. Presses made during a pause (cast, dodge, aim lock, rune, interact, quick item, saved combination) are kept and played on the first live step. Runes come out in the order pressed, one a step, and a kept cast waits for the last of them, so a combination tapped out during a pause still makes its spell |
| Slow motion | Rule | After a finishing blow the world plays 3 steps in every 10, for 50 steps after the last monster and 80 after a knockout |
| Knockback and stagger | Rule (`monsters.ts`) | Monsters are really pushed, and can lose their wind-up. The mage and villagers only recoil on screen for now |
| Screen kick | Look | The view jumps 3, 4.5 or 6 pixels the way the hit travelled and settles in 14 steps, with a one-pixel shudder while a pause holds |
| Flash and recoil | Look | Whoever was struck is drawn white, solid for 5 steps and then blinking, and shifted along the hit. The white copy is made on a scratch canvas |
| Impact spark | Look | The toon bursts `hit-light` for a light hit, `hit-spark-<tag>` for the rest, plus `hit-ring` on the ground under a big one. A weak hit always gets the element's spark and the gold `weak-burst` on top; a resisted one gets only `resist-clink`, a small grey puff with a few dull chips. Burning's ticks get neither. Particles do not move during a pause, so the flash stays up for as long as the world stands still |
| Damage numbers | Look | Pop up in the UI font, larger for a higher tier, red when the mage is the one hurt. A weak hit's number is 10 sizes bigger and gold, under the gold chevrons (`mark_weak`); a resisted one's is 2 sizes smaller and grey (the kit's `resisted` colour), under a grey shield (`mark_resist`). A marked number starts 14 pixels higher (`MARKED_HIGHER`), so it and its mark stand clear of the health bar |
| Warnings | Rule and look | The wind-up state: the monster turns steadily redder until it strikes (drawn by `HitFeelView.actor` with a `glow`, on the same scratch canvas as the white flash), with a ring on the ground where a slam or a glob will land |
| A blocked hit | Look | A hit that bounced off a shell (`hit-blocked`) is not a `hit`: no tier, pause, kick, flash or number. `hitFeelView.ts` starts one `shell-clink` glint on the struck monster's body, once per monster per step however many effects the spell carried. `shell-clink` is a toon burst of white glints |

`noteHits` reads the step's `actor-hurt` events at the end of `stepMonsters`, so it sees spells, monster hits and the defenses' traps (`stepDefense` runs earlier in the step). A trap's hit is a `hit` like any other but never pauses the game, since the mage neither dealt nor took it.

**Trees.** A wind spell biting into a forest tree lands like a blow too (see [Wood cutting](#wood-cutting)). It is not a hit on an actor, so `stepTimber` asks `pauseFor(world, tier)`, which starts the hit pause by the same rule as a hit (not within the gap after the last pause, unless tier 3) and returns the steps it holds the world: tier 1 for a cut and tier 2 for the felling stroke, and only when the mage made it. `hitFeelView.ts` answers `tree-cut` and `tree-felled` with the same looks as a hit of that tier: the tree flashes white and recoils the way it leans (`actor()` takes anything with an id and a place, and the play scene draws every prop through it), a `hit-spark-wind` flies from the cut, the cuts so far pop up like a damage number ("1/3"), and the screen kicks when the step paused or the tree fell. `thud(dx, dy, tier)` kicks the screen for a blow that is nobody's: the play scene calls it at tier 2 when a felled tree's crown hits the ground.

**Knockout.** At zero HP the mage is not removed like other actors. `noteHits` drops his cast, reports `mage-down` and starts a 90-step timer; until it runs out `stepHitPause` hands the rest of the step an idle intent, and since he is not alive nothing targets him and he blocks nobody. Then he wakes with full HP at the area's start (or the nearest free ground) and `mage-woke` is reported. On a defense night a knockout loses the night (see [The defense night](#the-defense-night)) and he lies there until the morning after (`feel.downFor` holds how long a knockout lasts, for the falling clip). Waking at the area's start is a placeholder: the design has him wake in the tower the next morning without some of what he gathered, which the day loop and the bag can do from `mage-woke`. He is drawn with his own `knockout` clip: he falls the way he was facing, once, and lies on its last frame until he wakes.

## Content tables

Content is data in `src/game/data/`, one table per file, each exporting its row type and its rows. They match the tables in the design doc, so filling a row there becomes a row here without new code. The lines the player reads in `villagers.ts`, `requests.ts`, `story.ts` and the hints in `spells.ts` are not written in the tables: each table reads them from the script when it is loaded (see [The script](#the-script)). `tests/data.ts` checks that ids are unique, that every reference (an item, a rune, an effect sheet, a sprite file) exists, that no two spells share a combination and that every rune is a spell on its own.

| Table | Rows today |
| --- | --- |
| `runes.ts` | Fire, water, earth and wind, named plainly (decided), none of them locked. `START_SLOTS` (1); the second slot is a skill (`skills.ts`) |
| `skills.ts` | The skill tree: Twin runes, then three skills in each of Magic, Fighting and Town life, each with its icon, line and what it changes, and `levelCost`, the XP from one level to the next (20, then 10 more each level). Placeholders, Claude's picks |
| `spells.ts` | Fourteen named spells: one per rune, an empowered one per rune pressed twice and one per pair of different runes, each with its grimoire line, and its hint from the script; the shapes (`SHAPES`), and the spells built from a named one in another shape |
| `items.ts` | The staff, the three defenses (see `wards.ts`) and eighteen others: gathered things (herb, redcap, ore, firewood, seashell), wood from a felled tree, what the requests brought (thorns, turnips, fish, stew), two brewing ingredients the store sells (honey, moon salt), bread and berry pie, the two potions, and the garden's seeds (herb seeds and redcap spores, `hold: 'sow'`). Each has a sell price, a buy price if the store stocks it (honey, moon salt, bread, pie, firewood, thorns, fish, stew, the two seeds), a line for the bag screen, and for food and potions the effects it lands on whoever eats or drinks it. Prices and amounts are placeholders |
| `plants.ts` | What grows at a gathering spot: in the forest herb patch, redcap cluster and deadwood (firewood); on the beach seashells, salt crust (moon salt) and driftwood (firewood) |
| `trees.ts` | The trees a wind spell can cut: oak and pine, each taking 3 cuts to fell, giving 2 or 3 wood and standing again 3 days later, with its layout file under `assets/props/trees/`. The numbers are placeholders |
| `crops.ts` | What grows in the garden: herbs (from herb seeds, 2 watered days, 2 or 3 herbs) and redcaps (from redcap spores, 3 watered days, 2 redcaps), each with a picture for every day grown. Placeholders |
| `monsters.ts` | Bramble Imp, Capling and Lantern Shade (the forest's), the Shell Crab (the beach's), the Rubble Mite and the Drip Slime (the mine's), the Dusk Moth, the Bark Ram and the Balm Toad (the raiders), and the Briar Mother and the Slag Golem (the bosses): HP, speed, behavior, damage and its tag, notice distance, range, hit radius, wind-up, strike and recover steps, poise, knockback, the weak element (decided for the forest's three; the rest are Claude's picks), the elements it resists (`resists`), `shell` (the crab only), `flies`, `siege`, `mends`, `boss` (its moves, their order, its feet and body) and drops (with a `count` for more than one). `WEAK_DAMAGE`, `RESIST_DAMAGE`, `WEAK_BITE` and `GREAT_BITE`, and `attackOf`, a row with a boss's move laid over it. Every number is a placeholder |
| `villagers.ts` | The starting five: name, role, HP, the route from their daytime spot to their evening one, and their lines of talk from the script |
| `requests.ts` | The ten requests of the first week (`REQUESTS`) and the fourteen daily jobs (`DAILIES`, with `DAILY`: their first day, XP and hearts): who asks, when, the goal and its other solutions, the reward and hearts, what a daily job waits for, and their lines from the script. `ALL_REQUESTS` is both |
| `recipes.ts` | Healing potion (2 herbs and a honey) and mana potion (2 redcaps and a moon salt), three game hours each. Placeholders |
| `upgrades.ts` | The five tower upgrades (`UPGRADES`): name, kind (`mage` or `tools`), the order screen's line, the gold and materials, an unlock they need, and `UPGRADE`, the numbers they give. All placeholders |
| `repairs.ts` | The one tower repair: the alchemy bench, for 40 gold, 3 herbs and 2 redcaps, which unlocks brewing. The cost is a placeholder |
| `wards.ts` | The three defenses: Ember trap (18 fire damage in a burst, three bursts), Frost ward (slows monsters within 88 pixels, thirty pulses) and Root barrier (a thicket with 90 HP), each 2 by 2 tiles, with its cost in items (2 thorns and a firewood; an ore and a moon salt, which is what ore is for; 3 herbs and 2 firewood). Each is also an item of the same id in `items.ts`. That the Root barrier is built of wood is decided; it costs 3 herbs and 2 wood. Every number is a placeholder |
| `story.ts` | The arrival's beats (`INTRO`) and each later day's (`DAYS`) with what each points at, the two leading paths (`PATHS`), the arrival's hour and spot, the naming rules, and from the script the cards (`CARDS`), the speeches (`LINES`), the beats' lines, `LANTERN_GOALS` and the offered names (`TOWN_NAMES`) |
| `waves.ts` | The four gates monsters come in by, and the raids: `FIRST_RAID` and the three `RAIDS`, each a list of rows (which monster, how many, at which gate, how many game minutes after dusk, at what share of its health), `ROUND_BOSS_HP`, and `raidOf(day)`, `wavesOf`, `waveCount`, `bossOf`, `castOf`. Placeholders |

## Input and controls

`src/engine/input.ts` only tracks what is held, what was pressed since the last step, where the screen was tapped, and which way the mouse wheel turned. It knows nothing about the game. A touch that starts on the left half of the screen is the walk stick, and every tap or click is a `Tap` for one step. The first finger or mouse button to go down is also followed until it lifts (for a mouse or pen the canvas captures the pointer, so it is let go even off the canvas; a touch is already held to the canvas it went down on): `pointerHeld()` says where it is now and `pointerDropped()` where it was let go this step. Several fingers work at once, so the stick walks while a thumb presses buttons. Every other finger is followed too: `fingersDown()` says, for each finger that is down, its pointer id, where it went down and how far it has slid since, and a finger let go is a `Lift` for one step (`lifts()`: its id, where it went down and how far it slid in all). A `Tap` carries the pointer's id too, so a finger can be followed from the moment it goes down to the moment it lifts. The canvas also answers a finger's own touch events (`touchstart`, `touchmove`, `touchend`, `touchcancel`) itself, calling `preventDefault` on each from a listener that is not passive, so the browser does nothing more with a tap: it makes up no mouse events or click after it and does not wait to see whether a second tap makes a double tap. `index.html` adds `touch-action: none`, no text selection, no long-press callout and no tap highlight on the page. `main.ts` calls `endStep()` after every step, so a press is seen by exactly one step.

`src/scenes/controls.ts` is the only file that turns keys into meaning, and it takes each action's keys from the player's settings (`src/scenes/settings.ts`, see [Settings and the options menu](#settings-and-the-options-menu)). The keys in the table below are the defaults. Once per step `readControls()` returns the `Intent` for the rules, a `UiInput` for the top overlay, and the pause, bag, mute and dev keys. Besides the menu keys and the tap, `UiInput` carries `point` and `drop` (the held pointer and where it was let go, which the bag screen drags items with), `slot` (a free number-row key pressed this step) and `quick` (a quick item key). It runs every step, so it and what it calls (`anyPressed` and `anyHeld` in `input.ts`, which take a list of keys, `actionOf` in `settings.ts`, which the HUD also asks for each hotbar slot every frame) are plain index loops that make no arrays or closures. No rule knows whether a keyboard or a touch screen is in use, and the HUD and overlays ask only to pick which hint to show (`touchActive()`): the menu buttons' keycaps and the close hints of the pack and grimoire are for a keyboard.

| Input | Keyboard | Touch |
| --- | --- | --- |
| Walk | WASD or the arrow keys | Drag on the left half: the stick snaps to 8 directions |
| Hotbar: which item is in hand | 1 to 6 take that slot (the number is written on it; they are not in the options menu, and a number the player gives to an action stops taking its slot). E steps to the next filled slot and Q to the last, and so does the mouse wheel (down is next). Or click a slot of the hotbar (bottom middle) | Tap a slot of the same hotbar, bottom middle |
| Runes (with the staff in hand) | U, I, O and P (fire, water, earth, wind): under the right hand, so the left hand stays on WASD. The number keys are not used. Or click a slot of the rune bar, which shows above the hotbar while the staff is held | The four round rune buttons around Cast. One turns yellow while its rune is in the combination, and is grey while its rune is locked |
| Shape of the spell (with the staff in hand) | 7, 8, 9 and 0: Bolt, Spray, Ring and Wall, pressed before or after the runes. With none, the runes cast in their spell's own shape. The shape's name shows over the runes pressed until the mage has cast that spell | With runes pressed, hold Cast and flick it: up casts them as a bolt, up and a little left a wall, left and a little up a ring, left a spray; down or right casts nothing. While a finger is on Cast a fan of the four shapes, each a picture and its name, opens round it the way each goes. A plain tap on Cast casts in the spell's own shape |
| The action key: cast the runes pressed (staff in hand), set down the defense in hand, eat or drink the food or potion in hand | K, or Space | The big button, red and named for what it will do (Cast, Place, Eat, Drink), unless it is the use button (see Interact). A spell goes the way the mage faces |
| Clear the runes pressed so far | H. The key is listed with the play keys, bottom left, only while there are runes to clear | The small round button with a cross, on the outer arc. It is on screen only while there are runes pressed |
| Dodge step | Shift (either) | The blue Dodge button |
| Aim lock: lock onto the nearest foe, or let go | L | The round button with a crosshair, beside Dodge. It is lit while a lock holds |
| Interact: talk to a villager, use a prop (the board in the square opens the request board, the stall the store, the bench in the tower its screen, the order book by the smithy Isolde's order book, the bed asks whether to sleep, a piece of the tower room's furniture with no other use rises into the air, see below), pick a plant, sow a seed in an empty garden plot or pick a ripe crop, pick a placed defense back up | J | The same big button: it turns green and is named for what it will do (Talk, Pick, Read, Sleep, Shop, Brew, Order, Take, Sow, Lift, Set) whenever there is something in reach to use, and is the action button the rest of the time |
| Grimoire | G opens and shuts it | The book button, top right, opens and shuts it (Close can be tapped too) |
| Bag screen | B, and B or Esc to close it. Drag an item from the pack onto a hotbar slot or a quick slot under it with the mouse, along the bar to move it, or off the bar to take food or a potion off. 1 to 6 put the chosen item in that hotbar slot, Z and X put food or a potion in a quick slot, and Q or E puts food on the hotbar or takes it off | The bag button, top right, opens and shuts it (tapping outside it closes it too). Drag items with a finger the same way |
| Quest log | R opens and shuts it; confirm on a quest follows it in the quest tracker (on the one followed, goes back to the story's goal); a long list scrolls with the choice and with the mouse wheel | The note button, top right, opens and shuts it (tapping outside it closes it too); a tap picks a quest and a second tap follows it; a finger slid up or down a long list scrolls it. The clock, and the quest tracker under it, move down under the menu buttons |
| Craft (from day 3): make defenses from materials | C opens the bag on its Craft tab, and switches between Pack and Craft while it is open; in the grimoire it turns the page between Spells and Skills | Tap Craft in the bag screen's title bar, or a tab in the grimoire's |
| Moving the tower room's furniture (the floating spell) | J at a piece with no other use, or L at any piece in reach (the bed and the bench too), lifts it. With a piece in the air he only walks, and it floats ahead of him: J sets it down on the square of floor in front of him, K or Space (or L) turns it, Shift sends it back where it stood. The keys are written down the left side, under the purse | The big button says Lift at a piece with no other use, and the aim-lock button says Move whenever a piece is in reach. With a piece in the air the big button says Set, the aim-lock button Turn and the dodge button Back; the stick walks it over |
| Pause | Esc (fixed: it cannot be given to anything else) | The pause button, top right |
| Quick items: eat or drink what is in the slot | Z and X, or click a slot under the bars | Tap a slot under the bars |
| Saved combination | No key. `Intent.saved` is read by nothing | Not in yet |
| In a menu | The walk keys or the arrows, the cast or use keys or Enter or Space to confirm, Esc to go back. An arrow, Enter or Space the player has given to another action stops working in menus | Tap |
| Mute and unmute | M | Not in yet |
| Dev overlay (dev build) | ` | |
| Asset lab (dev build) | F2 opens it and goes back to the game | |

### Touch buttons

The touch buttons appear once a touch has been seen, and the rune bar's slots and the keyboard's menu buttons go away. `src/scenes/touch.ts` is the one place that knows where each button is: `touchButtons()` lays them out for the screen's width, `touchButtonAt(point)` says which one a finger is on, and `isPushed(id)` lets the HUD draw a button pushed in for a few steps after a press. `src/scenes/layout.ts` puts the buttons together with the bars of the HUD: it holds where the hotbar, the rune bar and the quick slots sit (`hotbarSlot`, `runeSlot`, `quickSlot`), and `tapTarget(point, screen)` gives the one thing a tap or click pressed. The order things claim a tap in is written there once: a touch button that is on screen, then a rune slot (clicks only, without touch buttons), then a hotbar slot, then a quick slot. `controls.ts` asks `tapTarget` and turns the answer into the `Intent`; `hud.ts` draws at the same places, so the two cannot disagree. `controls.ts` does not import `hud.ts`.

```mermaid
flowchart LR
  down["pointerdown (touch)"] --> half{"left half,<br/>stick free?"}
  half -- yes --> stick["the walk stick<br/>moveAxis()"]
  down --> tap["a Tap, for one step"]
  tap --> at["tapTarget(tap)<br/>scenes/layout.ts"]
  at -- "dodge, lock, clear, rune0 to rune3" --> intent["Intent"]
  at -- "cast" --> fan{"runes pressed, staff in hand,<br/>not the use button (fanShown)?"}
  fan -- "yes" --> armed["armCast: wait for that finger"]
  armed --> lift["a Lift (lifts(), engine/input.ts):<br/>flickCast(dx, dy)"]
  lift -- "slid under 14 pixels" --> act
  lift -- "slid a way in FLICKS" --> fcast["Intent.shape and Intent.cast"]
  lift -- "slid down or right" --> none["nothing"]
  fan -- "no" --> use{"something in reach to use<br/>(mainButtonUse)?"}
  use -- "yes" --> interact["Intent.interact"]
  use -- "no" --> act["Intent.cast"]
  at -- "a hotbar slot" --> hold["Intent.hold"]
  at -- "a quick slot" --> quick["Intent.quick"]
  at -- "pause, bag, grimoire, requests" --> menus["Controls.pause, bag, grimoire,<br/>requests"]
  stick --> intent
```

- The buttons sit on two arcs around Cast, bottom right, in the order of the HUD mockup: the rune buttons on the inner arc, then Dodge, the aim lock and the clear button on the outer one. The rune buttons go dark without the staff in hand. The menu buttons are top right. Everything is right of the middle of the screen on every screen shape, so the stick never takes a touch meant for a button (`tests/touch.ts`).
- **Flicks.** Rune buttons are pressed as the finger goes down; the shape is flicked from the cast button. While the cast button has a fan (`fanShown` in `touch.ts`: the staff in hand, runes pressed, cast already or not, and the button not the use button; the play scene hands `readControls` the shapes learned then as `TouchState.fan`), a finger that goes down on it does not cast at once: `armCast` notes its pointer id, and it casts as it lifts. `flickCast(dx, dy)` reads how far it slid: under `FLICK_DIST` (14 game pixels), the runes in their own spell's shape; further, the nearest way in `FLICKS` (up a bolt, 120 degrees, up and a little left, a wall, 150 degrees a ring, left a spray), counted from 60 to 210 degrees; down or right, nothing, which is how to let go without casting. All four ways are in the quarter above and left of the button, because it sits in the screen's corner and a fan any other way would run off the screen; the two shapes he starts with have the plain ways. `readControls` gives a flick `Intent.shape` and `Intent.cast` in one step, and the rules take the shape before the cast; a shape and cast in the same step reshape the runes loaded even after they were cast, so a flick casts the same runes again in another shape. A flick to a shape he has not learned sends the shape alone, which the rules refuse and say so. A finger that went down while there was no fan presses the button as it goes down, as before. While an armed finger is down, the HUD opens a fan round the button (`flickFan` in `hud.ts`): the screen under it dims, the button is drawn again over it pressed in, and each shape is a round bubble the way it goes with the shape's picture (`shape_<id>` in the kit) and its name on a dark tab under it. Once the finger has slid far enough to pick a shape, that bubble grows and lights and the others fade; slid a way with no shape, all of them fade; a shape he has not learned is faint. Near the screen's edge the fan slides back in, keeping each bubble's direction. The bottom right buttons are a quarter bigger than the first touch layout (cast 38, runes, aim lock 24, dodge 28, clear 21 game pixels across the radius), and their sprites are drawn to match by `scripts/touchart.py`.
- **The big button is the action button and the use button in one.** `mainButtonUse(world)` in `touch.ts` decides which, and the play scene hands the answer to `readControls`, so the press and the picture cannot disagree. It asks `useHint(world)` (`src/game/useHint.ts`, pure), which says what the interact key would do from where he stands: talk to a living villager, pick a ripe plant, read the board, sleep, shop, brew, order a tower upgrade, sow or harvest at a garden plot, take back a placed defense, or lift a piece of the tower room's furniture (at a piece with no other use, which the button calls Lift), and nothing for a prop that answers nothing (the well, the tower's door) or a plant that is growing back. With an answer the button is green, carries that word and presses `intent.interact`; with none it is red and presses `intent.cast` for the item in hand. It stays the action button while runes are pressed and not yet cast, and while an aim lock holds, so a spell ready to throw is never swapped for a chat. With a piece of furniture in the air it is always the use button and says Set (`useHint` gives `setdown`). Those rules, and the words, are Claude's picks. While a piece floats the Dodge button is labelled Back and the aim-lock button Turn, and the aim-lock button says Move whenever a piece is in reach to lift (`hud.ts`).
- **The clear button** (a cross) is laid out always and drawn and pressed only while `clearShown(world)`: the staff is in hand and there are runes in the combination. It presses `intent.clear`.
- **The hotbar** is the keyboard's, bottom middle, and a tap on a slot takes it in hand (`tapTarget`). On a narrow screen, where it would run under Dodge, `hotbarPlace()` closes its gaps and slides it left, clear of every button's reach; the combination strip sits above it and follows it.
- A finger counts within `TOUCH_SLOP` (6 game pixels) of a button's edge. Between two buttons the nearer edge wins, so a pixel drawn on a button always presses that button.
- A touch on open ground presses nothing. Only the big button casts.
- On a phone held sideways a game pixel is about one CSS pixel, so the rune buttons are 39 pixels across and Cast is 61. The sizes and the layout are placeholders until they have been played on real phones.

The keys are placeholders.

## Settings and the options menu

`src/scenes/settings.ts` holds what belongs to the player and not to a game: the keys of every action and three volumes. It is kept in the browser's storage under its own name (`spellhaven.settings`), apart from the save, and is not part of the World. A new game or a loaded save changes none of it.

```mermaid
flowchart LR
  store["engine/storage.ts<br/>'spellhaven.settings'"] <--> settings["scenes/settings.ts<br/>keys per action, volumes"]
  options["overlays/options.ts<br/>the options menu"] -- "rebind(), resetKeys(), setVolume()" --> settings
  settings -- "keysFor(action)" --> controls["controls.ts<br/>readControls()"]
  settings -- "hintFor(action), walkHint()" --> hud["hud.ts and the menus<br/>key hints"]
  settings -- "applyVolumes()" --> audio["engine/audio.ts<br/>setVolumes()"]
  pause["Pause menu: Options"] --> options
  title["Title screen: Options"] --> options
```

- `ACTIONS` is the list of everything with a key, with its default keys and the name the menu shows. An action may have several keys by default (W and the up arrow, K and Space, both Shifts); the first is the one the hints show. A new action with a key is one more row there, and the options menu lays it out by itself.
- `rebind(action, key)` gives an action one key in place of all it had. If another action held that key it loses it, and if that leaves it with none it takes the first action's old key, so the two swap. Esc, the dev overlay key and F2 are fixed and are refused. No key is ever on two actions (`tests/settings.ts`).
- `parseSettings()` reads stored text. Anything missing or broken falls back to its default, so settings written by an older build still load after an action is added.
- The HUD's key hints (rune bar, quick slots, menu buttons, the play keys bottom left) and the hints the menus show (which key closes the bag, the grimoire or the quest log, takes a note, follows a quest, switches tabs, moves through a list) are read from the settings every frame, so they always show the player's own keys. Only the fixed keys (Esc, Enter) are written out.
- The options menu (`overlays/options.ts`) opens from the pause menu and from the title screen. Its three sliders move in tenths with left and right, or go where they are tapped. Confirm on a key row makes the menu wait for the next key press, which becomes that action's key; Esc or a tap leaves it as it was. While it waits, `capturing()` is true and the play scene does not treat the press as the mute key. `UiInput.keys` carries the step's raw key presses for this. "Default keys" puts every key back and leaves the volumes.
- With touch controls on screen the key rows are left out: the menu shows the volumes only.
- `optionsLayout()` says where each row sits and `optionsMove()` which row a direction key reaches, so the test checks that the menu fits every screen shape and that every row can be reached.

Placeholders: the default keys other than the ones Wes chose (runes on U, I, O and P, cast on K, use on J), the menu's layout and wording, and volume steps of a tenth. The mute choice is not kept. Touch has no options for its buttons.

## Scenes, overlays and HUD

A `Scene` (`src/scenes/scene.ts`) has `update()`, `draw(layer)`, an optional `drawText(screen)` and an optional `leave()`, which `main.ts` calls when the page is hidden or closed. `setScene` and `getScene` hold the one active scene.

The game opens on `TitleScene` (`src/scenes/title.ts`). It offers Continue, with the saved day and time, when the save slot holds a game this build can read, and New game, which asks a second time before replacing a save and starts the story (`newGame`, see [The story and the first week](#the-story-and-the-first-week)). Either starts `PlayScene` (`src/scenes/play.ts`), which owns the World, the list of playing effects, the overlay stack and the `SoundDirector`. The last button, Options, opens the options menu over the title. The dev build has one more button, Jump to, between New game and Options, which starts play from a kept moment, a snapshot or a point of the first week (see [Playtest menus](#playtest-menus-snapshots-and-moments)). A dev build page whose link or build names a snapshot does not open on the title screen at all: `main.ts` starts a `PlayScene` with that snapshot's World and `keep: false`. The pause menu has Back to the game, Options and Save and quit, which goes back to the title; in the dev build a fourth button, Cheats, opens the Cheats menu over it, and the menu's box grows to fit.

Behind its menu the title screen shows the town at night. It holds a `PlayScene` of its own, made with `keep: false` from a fixed seed and never stepped, so nothing in that town moves, saves or makes a sound (the title's own music and menu sounds come from `titleSounds` in `sound.ts`), and draws it with `PlayScene.drawStage(c, camera)` on the [HD stage](#the-hd-stage), the same call the play scene draws its world with, lit there for 9:15 PM with the buildings' windows lit on their models. On the title it is `wide`: the depth of field is sharp around the middle of the screen, where the play scene keeps it sharp around the mage. Everything that moves on the title is worked out from one step counter: the camera drifts along the town and back, a darker shade towards the top goes over the town, fireflies from `assets/ui/title/sparkle.png` wander and blink, and the logo (`assets/ui/title/logo.png`) sits still while a few gold and blue sparkles (`sparkle.png`, `sparkle-blue.png`) open and close at one spot around it after another, with a shimmer crossing its letters every five seconds (slices of `shine.png`). The logo is PixelLab art in a simple 16-bit look: a small stone tower in a blue wizard's hat with the name on a sign hanging from it, which Wes picked; the backdrop is Claude's pick.

```mermaid
flowchart TD
  c["readControls()"] --> o{"overlay open?"}
  o -- yes --> top["top overlay.update(ui)<br/>(G shuts the grimoire)<br/>the World waits"]
  top --> asked{"did the menu ask<br/>the rules for something?"}
  asked -- "yes, and it is still open" --> one["stepWorld once with only that act,<br/>onEvents, and the menu hears the events"]
  asked -- no --> menu["sound.inMenu: move, select, open,<br/>confirm and back sounds,<br/>music turned down"]
  o -- no --> p{"pause pressed?"}
  p -- yes --> push["push PauseOverlay,<br/>sound.menuOpened"]
  p -- no --> b{"bag pressed?"}
  b -- yes --> pushb["push BagOverlay,<br/>sound.menuOpened"]
  b -- no --> g{"grimoire pressed?"}
  g -- yes --> pushg["push GrimoireOverlay,<br/>sound.menuOpened"]
  g -- no --> j{"requests pressed?"}
  j -- yes --> pushj["push QuestLogOverlay,<br/>sound.menuOpened"]
  j -- no --> step["stepWorld(world, intent)<br/>notes taken at the board ride in as intent.take,<br/>quests followed in the log as intent.track"]
  step --> ev["onEvents: open the talk box or the request board,<br/>start effects, hit feel, pickup notes, toasts<br/>and the quest tracker's quest just done,<br/>play sounds and pick the music (sound.afterStep),<br/>start the circle opening on a new area<br/>and the fade after a rest,<br/>keep the last few for the dev overlay"]
  ev --> fx["stepFx, stepNotes (not on a step frozen by a hit pause)<br/>stepToasts, HitFeelView.step"]
```

Overlays (`src/scenes/overlays/`) are the menus that open over the play scene. They stack: the top one takes the input, and while any is open the World is not stepped and effects freeze. An overlay returns `'close'` from `update` to be popped. The menus the player opens (pause, bag, its Craft tab, grimoire, quest log, request board, store, bench, order book) go through `src/scenes/menus.ts`: the play scene lists how each is built, and `menuKey` is the one table of which key opens which menu, which key shuts the menu on top (a menu's own key; the bag key shuts either tab), and that the requests key opens the quest log over the board. Overlays pushed in answer to events (the talk box, story cards, the summaries, cutscenes) are not menus there and take no menu key. `push` puts one on top; `pushUnder` puts one at the bottom of the stack, to be read after everything open (the morning page of a defense day goes under the day summary). A cutscene (`overlays/cutscene.ts`, see [The signs of the night](#the-signs-of-the-night)) is the one overlay that moves the camera: it fills `PlayScene.cut` with where the view is centred and the stand-in actors to draw there, and the HUD is hidden while it runs. Every open overlay's sprites are drawn, bottom to top, and only the top one's text. The pause menu is the pattern for the rest: it works by key and by tap. What the menus do alike lives in `src/scenes/menu.ts`, and a menu keeps only what is its own: `dim` (the dark wash behind a menu), `menuInput` and `drawButtons` (a column of buttons), `listMove` (up and down a list, stopping at each end), `tappedOutside` (a tap or click off the menu's box closes it; every menu with a box does this) and `closeHint` (the hint for leaving: "Esc: close", "Esc or B: close" for a menu its own key shuts, or "Tap outside: close" once a touch has been seen; `keysOnly` drops a keyboard-only hint on touch). No menu asks which input is in use to word a hint. Item icons in menus and on the HUD are drawn by `iconCentred` in `ui.ts`. The bag screen (`overlays/bag.ts`) shows every stack in the bag on a 6 by 4 grid, in item-table order, with the chosen item's name, description and sell price beside it (the count is on the slot). An empty slot shows nothing beside it; an empty pack says "Nothing yet." From day 3 its title bar has two tabs, Pack and Craft: C or a tap on a name switches, and the Craft tab (`overlays/craft.ts`) lists what can be made (the three defenses) with what each costs and how many he has; confirm makes one and leaves the screen open. Its header carries the close hint: the keys, or "Tap outside: close" once a touch has been seen. Under the pack it shows the hotbar's six slots (a slot under each column, with its number key) and beside them the two quick slots (with their keys and the words "Quick items"). An item is dragged from the pack onto a hotbar slot or a quick slot with the mouse or a finger; an item on the hotbar is dragged to another slot to move it (the two change places), and food, a potion or seeds dragged off the bar come off it (the staff and defenses cannot be taken off). While an item is dragged its icon follows the pointer, the slot it was lifted from shows it faintly, and the slots it can go in are ringed. A press that does not move 4 game pixels only chooses the item. A tap on an empty slot puts the chosen item there; a tap on a filled slot chooses what is in it. By key, a hotbar slot's number key puts the chosen item in that slot, the quick item keys put food or a potion in a quick slot, and Q or E puts food, a potion or seeds on the bar or takes them off. For food and potions it has an Eat or Drink button (confirm does the same, and shuts the bag so he can be seen eating); for anything that can be held it shows the hint "Drag to a slot". Selling is done at the store. The bag key closes it as well as Esc. The grimoire (`overlays/grimoire.ts`) has two pages, Spells and Skills (the skill tree, see [Levels and the skill tree](#levels-and-the-skill-tree)), with tabs in its title bar; it opens on Skills while there are points to spend. The Spells page reads `world.spells` and has a row for each combination, with a column for each shape under the shapes' names: once the mage has cast the combination in any shape the row shows its runes and its name (the named spell's own once that is cast, the combination's word, such as Steam, until then), each shape's column the mana it costs once cast in that shape (a dash until then; a shape he has not learned has a faint heading over an empty column), and after the columns the hint of a spell he has been hinted at but not cast, on two lines when it is long. Rows he has not found show question marks. At the bottom is the count of spells found out of every combination in every shape (`everySpell()`). Its height follows the spell table (20 pixels a row and the shapes' heading, so the 14 rows fit the 384 pixel screen). G closes it as well as Esc, which the hint in its header says; with touch the hint says to tap outside, and the Close button does the same. The talk box (`overlays/talk.ts`) is pushed by the play scene when the rules report a `talk` event. It shows the villager's south-facing frame as a portrait, their name, role and hearts, and types the line out; confirm or a tap shows the whole line, then closes the box, and cancel closes it at once. The store's and the bench's screens are in [their own section](#the-store-the-alchemy-bench-and-eating), and the order book's in [Tower upgrades](#tower-upgrades).

Every menu marks its selected item with one of two kit pieces, the select ring or the primary button (the options menu's rows use a flat panel through `highlight`), and `panel` in `ui.ts` draws those through `scenes/menuFeel.ts`. A highlight that was not at that place on the frame before has just landed: it pops (three pixels bigger on each side, back, one pixel in, settled, over a sixth of a second) under a short flash. When the selected item is chosen and the menu stays open, every highlight on screen dips two pixels and springs back. While the dev build's clock is stopped, `main.ts` turns on `feelStill`, which draws every highlight at rest with no pop, flash or dip, so a script's picture of a menu shows it at rest whatever the frame times were. The motion is tables of whole pixels read by time, so it looks the same at any refresh rate, and no menu knows about it: the title screen, the pause, options, bag, store, bench, board and log screens, and the ring on a pressed rune in the HUD all get it. It moves existing kit art; there is no new sprite.

All UI text is set through `uiFont(size)` in `ui.ts`, which picks the title face (Pixelify Sans SemiBold) from 24px up and the body face (Pixelify Sans Medium) below, each shrunk by its own scale so a line takes about the room the layouts were made for. `label` gives small outlined text a 2px outline and large text a 3px one, as a thicker outline fills in the small letters. Panels are drawn at game resolution and the words at the device's, so letters stay smooth while the frames keep square pixels.

With the touch controls on screen (`touchActive()`), `uiFont` draws every letter `TOUCH_TEXT` (1.25) times bigger, as a phone held sideways shows the game's 384 rows in about as many CSS pixels. Layouts are made at the keyboard size and stay where they are; what grows with the text is the gap between lines where text runs on (the talk box, story cards, cutscenes, the quest tracker, the request log, remarks), through `lineH(gap)`. A box with room for only so many lines (a note on the board, the bench's and a ward's about text, the grimoire's hints and skill text, a talk line that runs to a third line beside the next hint) wraps through `fitWrap`, which draws the text as big as it can while it still fits, down to the keyboard size, and a title in a narrow box through `fitSize`. Menus and panels keep their size.

A menu never changes the World itself. It calls the play scene's `ask(act)`, and the act goes on the next step's `Intent` (`intent.act`), where `stepTower` checks it and carries it out or refuses it. If the menu is still open, the scene steps the World once with nothing but that act and hands the step's events to the menu's `onEvents`, which is how the store shows "Bought Honey" or "Not enough gold".

Draw order, back to front. The world is drawn by the [HD stage](#the-hd-stage), on its own canvas under the game's; everything else goes on the game's layer over it, and the text last, on the real canvas:

```mermaid
flowchart LR
  stage["The HD stage, canvas #hd<br/>(PlayScene.drawStage)"] --> ground["The ground plane: the kept ground picture,<br/>the lit sheet (the shore's waves, the garden plots' soil,<br/>trap runes and sleeping barriers, monsters' remains,<br/>the floating spell's grid and square),<br/>the shining sheet (the square a defense in hand would take,<br/>warning rings and glob shadows, the aim lock's ring,<br/>effects marked behind), and the ground shadows"]
  ground --> t["Models, then cards, each standing at its ground line:<br/>props (a tree being cut or felled: timberView.ts;<br/>a floating piece of furniture held up by floatLift),<br/>the garden's crops, actors, frost wards,<br/>raised barriers and the mage<br/>(the tower room's windows and fire as cards just in front of their prop, drawOnProp),<br/>then the request marks and the story's markers,<br/>shining cards just in front of what they mark"]
  t --> f["The front sheet, over everything:<br/>the bench's bubbles or glint, frost on slowed monsters,<br/>effects marked front, globs in flight,<br/>dev overlay boxes (dev build only)"]
  f --> glow["Glow balls, the spells' particles,<br/>then the final pass (ink, depth of field, bloom)"]
  glow --> layer["The game's layer, canvas #game:<br/>cleared where the stage shows through"]
  layer --> fade["Fade from black<br/>after a rest"]
  fade --> ea["The story's arrow<br/>at the screen's edge"]
  ea --> h["HUD and clock sprites<br/>screen space"]
  h --> ir["The crossing's circle, iris.ts<br/>black but a circle round the mage,<br/>over the world and the HUD"]
  ir --> ov["Overlays"]
  ov --> x["Text<br/>drawText, on the real canvas<br/>(the HUD's words clipped to the circle)"]
  x --> no["With no stage: the line saying<br/>the device cannot draw the world"]
  no --> tm["The frame timer<br/>dev build, when on"]
```

Each thing standing at its own ground line on the stage is what lets the mage walk behind a hut and in front of it. The camera (`PlayScene.camera`) follows the mage and stops at the map's edges. An area smaller than the screen, which is only the tower's room, is centred instead: sideways on the whole screen, and up and down in the space above the rune row and the hotbar at the bottom (`BOTTOM_BARS`, 80 pixels), so they do not cover the room's door. A gathering spot draws its plant's sprite, or its picked sprite while it grows back. A prop with `upgrade` draws nothing until that tower upgrade is built. Walking into another area takes a crossing in the rules, while a circle closes on the mage; when he arrives (at the exit's spot, or the nearest free spot if somebody is standing there, through `roomNear` in `area.ts`) the scene drops the effects and notes that were playing and the circle opens on him (see [The crossing and its circle](#the-crossing-and-its-circle)). After a rest until dusk the screen comes up from black over 24 steps (`FADE_STEPS` in `play.ts`). A pickup note (`scenes/notes.ts`) is the item's icon at three times its size and "+2 Herb", centred and drawn with the text over the world, floating up over the mage for a second when pieces of a drop reach him (see [Drops](#drops)); pieces of one item caught within `NOTE_MERGE` steps of each other add up on one note, and a note for another item caught meanwhile stacks above it. A potion taken from the bench gets one too. Like effects, notes belong to the scene and are not saved. The pieces themselves are drawn on the stage with the other props, by `dropView.ts`. A villager is drawn from their own sheets: the frame for the way they face while they stand, and their six-frame walk clip in that direction while they walk (`assets/villagers/villagers.json` gives the layout all five share). A villager or monster that has lost HP gets a small bar over its head. The screen kick moves the stage's camera; the HUD does not move. Damage numbers are drawn with the text, over the world. The HUD (`src/scenes/hud.ts`) reads the World and holds no state: health, mana and XP bars top left (the XP bar gold, with the level written where the others have an icon), under them the gold, the two quick slots (their keys written on them, each with the item's icon and how many are left) and, while a potion brews, a chip with the time left or "Ready"; the hotbar bottom middle (six slots, the one in hand ringed, each with its item's icon and how many are left, each slot's number written on it, the step keys written at its ends, and the name of what is in hand above it when that is not the staff); above the hotbar, while the staff is in hand, the rune bar (one slot per rune, ringed while it is in the combination, an empty stone while it is locked), the combination so far above it (one stone per rune slot he has) with the name and cost of what it makes once the mage has cast that spell (only the runes until then, with the shape's name over them when one is pressed), and bottom right the four menu buttons (grimoire, pack, requests, pause) as a column of small round buttons (`menu_*` in the kit, 21 pixels across), each with a keycap to its left naming its key (and "+N" by the grimoire's while skill points wait), and bottom left the play keys (walk, cast, dodge, aim lock, use, and clear while there are runes to clear) as quieter hints: a column of small bare glyphs, each with its key written to the right (no keycap), drawn faded. All of these show the keys and are not pressed themselves; once a touch has been seen they, and the rune bar's slots, give way to the touch stick and the [touch buttons](#touch-buttons); the hotbar stays, its slots tapped, and the combination sits just above it. The rune keys are on the rune slots; the mute key and the dev keys are shown nowhere. The clock panel, top right, is drawn by `day.ts`, and under it the quest tracker by `questView.ts` (see [The quest tracker and the quest log](#the-quest-tracker-and-the-quest-log)). `src/scenes/toasts.ts` turns some events into a line of text at the top of the screen for three seconds (a fizzle and why, a new spell, a rune unlocking, a new level, the second rune slot learned, a potion ready, the bench mended, a tower upgrade built, why he cannot eat or drink just now, why nothing happened at a garden plot or why an earth spell made no plot); the play scene also pushes a few of its own, such as the store or the order book being shut; like the effects, the list belongs to the scene and is not saved. `src/scenes/ui.ts` has the parchment helpers the HUD and overlays share (`panel`, `bar`, `icon`, `label`), with margins and colours read from `assets/ui/kit.json`.

## The HD stage

The world is shown on a small lit 3D stage, the "HD-2D" look, and this is the only way it is shown: the game needs WebGL2 (see [With no stage](#with-no-stage)). The ground is a plane seen from a camera that looks down at an angle, buildings, trees and furniture are models, characters and small props stand up as cards, and the picture is lit, shadowed and finished with depth of field and bloom. The rules know nothing of it, and the scenes draw for it with ordinary Canvas 2D functions. `PlayScene.draw` and the title screen call `PlayScene.drawStage(c, cam, wide)`, which asks `hdFor(c)` (there is a stage, and the drawing is to the game's own layer); when it is true, `drawWorldHd` hands the world to `HdView` (`src/scenes/hdView.ts`), which catches the ordinary Canvas 2D draws on atlases and sheets, and `HdView` hands those to `Diorama` (`src/engine/diorama.ts`), the game's renderer, built on Three.js (see [Three.js under the stage](#threejs-under-the-stage)). The stage draws on its own canvas, `#hd`, under the game's canvas, `#game` (`index.html`); the play scene then clears the game's layer so the stage shows through, and the fade, the story's edge arrow, the HUD, the crossing's circle, the overlays and the text are drawn over it (see the draw order under [Scenes, overlays and HUD](#scenes-overlays-and-hud)). The tower's room and the title screen's town are on the stage too. It is looks only: nothing on it is saved, and the rules know nothing about it.

```mermaid
flowchart TD
  draw["PlayScene.draw, or the title screen<br/>PlayScene.drawStage"] --> q{"hdFor(c)?<br/>a stage (Three.js on WebGL2),<br/>the game's own layer"}
  q -- "no" --> none["nothing of the world is drawn<br/>(main.ts says why)"]
  q -- "yes" --> begin["drawWorldHd, HdView.begin<br/>camera, the ground picture, the water grid,<br/>the sun from lightAt"]
  begin --> sheets["the effect sheets<br/>lit: waves, plots, ground defenses, the floating grid<br/>shining: rings, the lock, effects behind<br/>front: effects in front, notes"]
  begin --> still{"the still scenery:<br/>did a prop that stands still change,<br/>or the area? (HdView.still, stale)"}
  still -- "yes" --> rec["HdView.scenery, Diorama.record:<br/>propShape for each still prop, the trees beyond the edge,<br/>kept on the graphics card"]
  still -- "no" --> kept["drawn again from the graphics card<br/>as it is"]
  rec --> hdend
  kept --> hdend
  begin --> things["each moving prop, actor and ward<br/>propHd: a model, a box, a card or flat<br/>actors: drawn into the live atlas, stood up as cards<br/>marks over heads and the board: cards that shine"]
  begin --> lights["lights and glows, every frame<br/>propLights: lamps, fires, lit windows; shots, the cast"]
  sheets --> hdend["HdView.end<br/>dust or fireflies, the look for the hour,<br/>sends what changed to the graphics card"]
  things --> hdend
  lights --> hdend
  hdend --> l0["1. the lights (Three.js): the sky,<br/>the sun or moon aimed at the screen,<br/>the 16 nearest lamps that reach the view,<br/>the shadow lamp"]
  l0 --> p0["2. the shadow maps, drawn by Three.js at the first lit draw:<br/>every model face and card that throws a shadow,<br/>still then this frame's, from the sun<br/>and from the shadow lamp if one is lit"]
  p0 --> p1["the ground's shadow picture, half size, blurred<br/>the sun's shadow on the ground plane,<br/>contact patches, ovals"]
  p1 --> p2["3. stage, in the lit scene: the ground plane<br/>tiles, water, lit and shining sheets,<br/>shadow picture, the sky, the lamps"]
  p2 --> p3["models: their panels, still then this frame's,<br/>in the shadows of the lights they face"]
  p3 --> p4["ink pictures: ground and model panels again<br/>into the ink target: depth, face normal, model id (FRAG_ID)"]
  p4 --> p5["cards: still card props, then characters and the rest,<br/>in the shadows of the sun and the shadow lamp"]
  p5 --> p6["front sheet, unlit,<br/>FRONT_LIFT above the ground"]
  p6 --> p7["glow balls"]
  p7 --> p8["4. soft copies: a half-size blur,<br/>a quarter-size copy of the bright parts"]
  p8 --> pt["the spells' particles (ToonFx):<br/>inked shapes, flats, trails, rings, unbloomed"]
  pt --> p9["5. final pass on the screen: ink, depth of field,<br/>bloom (softer after dark), light shafts,<br/>highlight roll-off, vignette"]
```

### Three.js under the stage

`Diorama` is built on Three.js (the `three` package), which owns the graphics card: the `WebGLRenderer` on `#hd`, a `PerspectiveCamera`, the render targets the passes draw into (with `DepthTexture`s for the depth of field and the ink), the textures and the vertex buffers, every draw call, and the light: the sky, the sun or moon and the lamps are Three.js lights, and Three.js draws their shadow maps (see [Lights and shadows](#lights-and-shadows)). The look is still the stage's own: its shaders are the GLSL at the top of `diorama.ts`, one material for each pass in the diagram above, and the passes run in that order. What is lit (the ground, the model panels, the cards, and the ground's sun shadow) uses `ShaderMaterial`s with `lights` on, so Three.js hands them its lights' uniforms and shadow maps and its own shader chunks for reading them; the rest are `RawShaderMaterial`s (GLSL 3). `Diorama`'s methods are what `HdView` calls, so nothing above it knows Three.js is there.

```mermaid
flowchart LR
  hdview["HdView<br/>card, face, panel, shade, contact, blob,<br/>light, glow, picture, grid"] --> dio["Diorama<br/>engine/diorama.ts"]
  dio --> batch["Batch (one for cards, model panels,<br/>shadow casters, contact shadows, glows,<br/>the ground, the front sheet)<br/>an InterleavedBuffer filled each frame,<br/>only the filled part sent (updateRanges)"]
  dio --> tex["Textures: the two atlases, the sheets,<br/>the ground; a changed rectangle sent<br/>with renderer.copyTextureToTexture"]
  dio --> rt["WebGLRenderTargets: the ground's shadow picture,<br/>scene, ink (colour + DepthTexture),<br/>half and quarter for blur and bloom"]
  dio --> world["the lit scene (world): AmbientLight (sky),<br/>DirectionalLight (sun or moon, its shadow map),<br/>16 PointLights (the first with a cube shadow map),<br/>the casters on layer CASTS, the lit meshes"]
  batch --> mats["ShaderMaterials with lights: ground, card, sunGround<br/>RawShaderMaterials: depth, lampDepth, id, front,<br/>shadow, glow, copy, blur, bright, final"]
  world --> mats
  tex --> mats
  rt --> mats
  mats --> r["WebGLRenderer.render,<br/>one call per pass"]
```

- Each list of corners (`Batch`) is a Three.js mesh over one `InterleavedBuffer` (nine numbers a corner: x, y, h, u, v, texture, sway, glow, fade). The texture number is the atlas plus four times an id: a model's (1 to 255, which the ink uses too) or `CARD` (256) for every card, which is how the card shader tells a card from a model's face. It is filled anew each frame without making anything, and only the part filled this frame is sent and drawn (`addUpdateRange`, `setDrawRange`). A list that outgrows its buffer gets a new, bigger one, since a buffer on the graphics card cannot grow. The model panels are drawn twice from one buffer, by two meshes: in colour, and into the ink's picture. The ground's one quad is drawn three times: into the ground's shadow picture, in colour and into the ink's picture.
- The cards, the model panels, the shadow casters and the ground shadows each have a second, kept list for the still scenery (`stillCards`, `stillPanels`, `stillCasters`, `stillShadows`, made with `kept`). `Diorama.record(owner, draw)` empties them, sends every card, face and shadow `draw` makes into them instead of this frame's lists, and marks them to be sent once. From then on each pass draws the kept list before this frame's, and nothing more is sent until the next recording. `Diorama.scenery` notes who recorded what is kept, so a second scene drawing the stage (the title screen's town, the lab's test ground) records its own.
- What is lit is drawn through the lit scene, `world`: it holds the lights, the casters' meshes and the lit meshes, each lit mesh hidden but while it is drawn. `drawLit` shows the lists of one pass (the still scenery's, then this frame's) and renders the scene once, so they get the scene's lights and shadows; the unlit passes render their mesh alone. The casters' meshes sit on the layer `CASTS`, which only the shadow cameras see, so they are never drawn in colour, and draw into the shadow maps with `depth` (the sun's) and `lampDepth` (the shadow lamp's), which cut each quad out by its picture's alpha and sway as it does.
- Places stay in map pixels. Every stage mesh carries the same fixed matrix (`STRETCH`), which turns map pixels (x, y, h) into the scene's space, so the shaders work in map pixels and the camera works in the stretched space described below.
- Textures are sent as drawn, not flipped, with their alpha multiplied in, no mipmaps, and colours are not converted (`ColorManagement` is off and the output is linear), so the picture comes out as the shaders give it.
- `Diorama.info` gives Three.js's own count for the last frame (draw calls, triangles, textures held); the dev build's frame timer shows it.

### The camera and the game's pixels

The camera looks down at `PITCH` (36 degrees from level) with a field of view of `FOV` (14 degrees), both in `diorama.ts`. The field of view is narrow on purpose: the camera stands far back (`D` grows as `FOV` shrinks, so the middle of the screen keeps one game pixel per map pixel), and the picture is close to a flat one. A wide one (it was 32 degrees) made things near the bottom of the screen much bigger than things near the top, and on a phone held sideways, whose screen is more than twice as wide as it is tall, stretched what stood near the sides. `Diorama.begin` aims Three.js's `PerspectiveCamera` at the middle of the view the scene's camera gives (`PlayScene.camera`, the screen's top-left corner on the map in game pixels), and the stage is stretched (`STRETCH`): distances back along the map by 1 / sin(PITCH), heights by 1 / cos(PITCH). So in the middle of the screen one map pixel along the ground and one pixel of height each cover one game pixel, the size the art was drawn at, and a point Y pixels back and H pixels up is drawn Y + H rows above its foot. Away from the middle, perspective takes over, a little: the far ground shrinks slightly toward the top of the screen. Everything is placed in map pixels, as the rules have them. `Diorama.project` gives where a map point lands on the screen and `Diorama.ground` the reverse (a ray from the camera to the ground plane); `HdView.at` uses `project` so damage numbers and pickup notes, written with the text, sit over the right spot.

**Upright things stand upright on the screen.** A camera that looks down leans everything that stands outward toward the screen's sides, more the wider the screen (most on a phone held sideways), and pixel art leaned like that looks sheared. So the vertex shaders straighten them (`STRAIGHT` in `diorama.ts`): a corner above the ground is moved across, in the camera's own space, to where the screen shows the ground straight under it. Its depth is kept, so what hides what does not change. A post, a wall's edge or a tree trunk stands straight wherever it is, and a card is a plain rectangle of evenly sized pixels. Each straightened corner passes on its depth over its foot's depth (`s`) with every value it hands the fragment shader (`vMapS`, `vUVS`, the shadow-map coordinates), and the fragment shaders divide it back out (`UNPACK`), so a picture is spread evenly over the moved shape, without a kink along a quad's diagonal. The ground (height 0) is not moved, nor is anything seen from a light: the shadow maps (`LIGHT_VIEW`) see things where they really are, and the light and shadow on a straightened thing are those of its real place. Glows are straightened the same way, and `Diorama.project` gives a point's place as drawn: straight above its foot.

The ground is one plane much larger than the area. Off the map the tile at the edge repeats and fades into haze, and outdoors `makeBackdrop` stands trees beyond the map's edge wherever the edge is grass or forest floor. In the tower's room (`void`) there is nothing beyond the walls. Water tiles ripple, with a slow sheen and glints, worked out in the ground's shader from a grid of which map corners are water.

### How sprites get onto the stage

`HdView` keeps two atlases and three sheets. The fixed atlas (2048 by 2048) holds each sprite file once, its inked copy, put on a shelf the first time it is asked for; a model's bare copy goes there too (see [Ink](#ink)). The live atlas (2048 by 1024) is filled anew every frame: `drawn(box, footY, draw)` runs an ordinary drawing function (`drawMage`, `drawMonster`, `drawStandee`, a hurt barrier, a tree's cut clip) into the box on a scratch canvas, noting where it really drew (`note`, the same check the sheets use), and only that part, reaching down at least to the foot line, goes on a shelf of the live atlas (`capture`). The result stands as a card where that part was in the box. A character fills a small corner of its 128 by 136 box, so the live atlas holds about a quarter of what it would with whole boxes. A card stands up from its foot line; whatever of the picture is below the foot line lies on the ground. A card can sway in the wind, shine by itself, be held up off the ground (a floating piece of furniture) and throw a shadow of its own picture or of a drawing without its health bar. A thing that is only a frame of a sprite sheet does not need the live atlas: `frame(path, sx, sy, w, h, x, y, footY)` stands that part of the sheet's cell on the fixed atlas as a card, so its frames are sent to the graphics card once. The frost wards and a raised barrier that is whole and not reeling from a blow are drawn that way (`wardHd`, `barrierHd` in `defenseView.ts`); a hurt barrier goes through `drawn`, with its health bar and its hit feel.

The three effect sheets cover the part of the map the screen can see (`covered`, worked out once for each screen width from where the screen's corners land on the ground). The scene draws on them with the same functions as before, in map pixels: `lit` lies on the ground under its light and shadows (the shore's waves, the plots, trap runes and sleeping barriers, the room's grid), `shining` lies on the ground and is not dimmed by the dark (the square a defense would take, warning rings, the aim lock's ring, effects marked behind), and `front` floats `FRONT_LIFT` (14) pixels above the ground in front of everything, unlit (the bench's bubbles, frost on slowed monsters, effects marked front, globs, notes, the dev boxes).

**Marks over heads stand up.** The request marks (a note over a villager with something to ask or take, a heart over one with thanks, a note over the board) and the story's markers are not on the front sheet: the sheet is flat and near the ground, so a mark drawn on it high over a tall model was really a patch of ground behind that model, sank into it (the board's roof cut through its note) and had the model's ink line drawn across it. Instead `requestMarks` (`requestView.ts`) and `storyMarks` (`storyView.ts`) give each mark as a `Mark`: where it is drawn, and the foot of what it marks. `drawWorldHd` stands each one up with `drawn` as a card `MARK_FRONT` (4) pixels in front of that foot, at glow 1 so it shines by itself at night. Standing up, a mark hangs at its true height over a villager or the board, and like any card in front of a model it hides the model's ink line behind it.

### Shapes and models

Each prop sprite has an entry in `assets/props/shapes.json`, read by `src/scenes/shapes.ts`, and `propHd` in `play.ts` draws the prop by it. A turned sprite (`-e`, `-n`, `-w`) uses its own entry when it has one, then for a `-w` sprite the `-e` entry (its mirror), then the entry of its south view (`shapeEntry`; `ownShape` says whether the entry is the sprite's own rather than its south view's). How to choose a shape for new art is in [The asset pipeline](ASSETS.md#the-asset-pipeline).

| Shape | On the stage |
| --- | --- |
| `flat` | Lies on the ground and throws no shadow (rugs, cabbages) |
| `ground` | Not on the stage at all: painted into the `lit` ground sheet with the garden's soil, under everything, so the stage's ink draws no outline round it (the soil sheets are also left out of the ink pass at boot, since they draw their own lip). The soil of a plot, `plot-soil` and `plot-soil-wet`, the mage's garden plots and Tobin's alike (`inGround`; the play scene's `groundHere` gives the area's props with such a sprite, and `drawPlots` lays them) |
| `card` | Stands up as a picture and throws its shadow (lamp posts, signs, the cat) |
| `box` | A box fitted to the sprite by `boxOf` in `hdModels.ts`: its top `depth` rows are laid level as the top, the rest stands as the front at the foot line, and rows under the foot line lie on the ground. `side` is the depth for the east and west views when they borrow the south view's entry. It can also take `back`, `sides` and `legs`, from an entry of the sprite's own only (see [Rooms on the stage](#rooms-on-the-stage)) |
| `model` | A model made by hand in `art-src/models/models.ts` and kept as a file in `assets/models/`: the buildings, the well, the stall, the board, the forge and hearth, the barrel, the hay bale, the fence, the trees and their stumps, the bush, the rock, the potted plant (`plant()`, one model per facing: the pot in the round, the leaves standing as drawn, and the same leaves mirrored behind them, darker) and the tower's room |
| `decal` | A picture laid over another prop (the room's window, the upgrades' runes, crystal and chimney): upright, no shadow |

A card or a decal whose picture hangs above its ground line (its `foot.y` is more than its height, as for the pieces `onTower` hangs on the tower's spire and round its door) is held up by that gap: `propShape` lifts it by `foot.y - h`, so it stands at its ground line where it hangs, not down on the ground.

Models are files: each sprite with a `model` or `box` shape has a glTF binary in `assets/models/` named like it (`props/inn.png` has `models/props/inn.glb`), read at boot by `loadModels` in `engine/assets.ts`. A file holds the model's faces and lit windows as quads, in the sprite's own pixels, with each face's shade, sway and whether it throws a shadow as attributes of its own, and every shape of a sprite that comes in several as a scene (the layout is at the top of `engine/modelFile.ts`). Being glTF, a file opens in Blender or any glTF viewer, wearing its sprite. The files are made, never edited by hand: `art-src/models/models.ts` is their source, the code that shapes and fits each model, and `npm run models` (`scripts/models.ts`) runs it and writes them, with a box for each `box` sprite fitted to the size and foot point the areas place it at (the unmended bench takes the mended one's, as it stands in for it). `tests/models.ts` fails while a file differs from what its source makes, or while the glTF validator finds an error or a warning in one.

```mermaid
flowchart LR
  src["art-src/models/models.ts<br/>Kit: faces fitted to the sprite;<br/>SOURCES, HINGE, boxOf"] --> bake["npm run models<br/>scripts/models.ts"]
  json["assets/props/shapes.json<br/>box depth, back, sides, legs"] --> bake
  areas["the areas' props<br/>each box sprite's size and foot"] --> bake
  bake -- "writeModel" --> glb["assets/models/**/*.glb<br/>glTF 2.0"]
  glb -- "loadModels, readModel" --> reg["engine/assets.ts<br/>assetModel(sprite)"]
  reg --> pick["hdModels.ts<br/>modelFor, modelOf, hingeOf"]
  pick --> view["HdView.model"]
  glb --> lab["the asset lab's Models tab"]
  glb -. "tests/models.ts: same bytes as the source makes,<br/>the glTF validator finds nothing" .- src
```

`modelFor(path, id)` gives the model for a sprite. The trees come in several shapes, five oaks and four pines built in the round, and a tree picks one by its prop id, so it keeps its shape. A model has no art of its own: each face wears a piece of the prop's sprite. The models are fitted to the sprite's drawn lines with a `Kit`: a corner the sprite draws at pixel (sx, sy) can stand at any depth Y if its height is footY - sy - Y, and it still lands on its own pixel, so the picture lies on the shape as it was painted and depth is the only thing chosen. Faces the sprite does not show (side walls, the far slope of a roof) wear a clean piece of the same picture. A model's windows light up from inside at night, with a glow in front. A tree being cut is its model wearing the cut picture: `TimberView.pose` says which picture, how far it leans and how far it has faded, and `propHd` hinges the model above the stump's height (`hingeOf`, kept in the tree's model file), lays it over and dissolves it, with the stump's model left standing.

### Rooms on the stage

Indoors the camera comes in closer: `drawWorldHd` zooms by `ROOM_ZOOM` (1.5), less if the room would no longer fit the view's width, and centres the camera on the room, following the mage up and down it. `HdView.begin` takes that `zoom`, and the stage shows 1/zoom of the screen's view, drawn that much bigger. The room itself is a cutaway model, `room()` in `hdModels.ts`: the floor, the back wall, side walls tiled with the back wall's stone, and dark caps along the tops of the walls. All its faces are `flat`, so it throws no shadow on its own floor. It is lit by its own point lights, the fire in the fireplace and a pool of daylight or moonlight under each window, under an ambient lower than outdoors, and outside the map there is nothing (the look's `void`), starting two pixels inside the map's edge. Furniture with the `box` shape can take `back` (rows standing upright at its far edge, such as a headboard), `sides` (side walls, for a solid thing such as a bookshelf) and `legs` (a table's far legs). They belong to one picture, so `modelFor` uses them only when the entry is the sprite's own: the south view, or a turned view with an entry of its own (`props/bed-e`, `props/bench-n` and so on; a `-w` view uses its `-e` entry). A turned view that borrows the south view's entry is a plain top and front, `side` rows deep. The ground plane is drawn with a small polygon offset, pushed back in depth, in both the colour pass and the ink pass, so a model face lying on the ground (the room's floor) never fights it for depth; without it the ink drew flickering lines. When only part of a picture changes, `Diorama.picture` (`rows`, `from`, `cols`, `left`) sends only that rectangle of the canvas, with Three.js's `copyTextureToTexture` from a texture that stands for the canvas and is never drawn with.

### Lights and shadows

All the light on the stage is Three.js's: an `AmbientLight` for the sky, a `DirectionalLight` for the sun or moon, and sixteen `PointLight`s for the lamps, set afresh each frame in `Diorama.end`. Three.js draws their shadow maps and hands the lit shaders their colours, places and maps; how they add up is the stage's own (`LIT` in `diorama.ts`), because the sprites are painted with their shading and no surface turns its face to a light: the sky lights everything, the sun lights what it can see, and a lamp lights what is near it on the map.

- **The sky and the sun.** The look's light for the hour (`skyColour` from `day.ts`; `nightOf` says how dark it is) is split between them: the sky gets what is left in the sun's shadow (`ambient` times `shadowTint`, by `shadowAlpha`), and the sun brings the rest. So a point in the open is lit exactly as before, and a point in the shade by the sky alone. The sun's way is the light of the hour from `lightAt` (see [Ground shadows](#ground-shadows)), thrown further: lean times 1.25 and reach times 1.5. Indoors the tower's room has its own lower light and the short `INDOORS` sun.
- **The lamps.** Up to 16 point lights, from the lights whose pool reaches into the view (or below it, where what stands south of the view rises into it: `Diorama.end` leaves the rest out, as every pixel works out every lamp that is lit); when there are more, the ones nearest the middle of the screen win. The lamp posts and the lit lantern at night, the hot forge and the lit hearth, the tower room's fireplace and the daylight under its windows, a house's lit windows, a shot in flight (by its element), the mage while he casts and the Lantern Shade give light. A lamp lights a round pool on the map, as bright as before: its falloff is worked out in map pixels, so Three.js holds its reach in the stretched scene (`radius / SIN`), and the shaders read each lamp's place on the map and 1 over its reach from `uLampAt`, set once a frame in the same order as Three.js's `pointLights` (the shadow lamp first), not worked out again for every pixel. The sixteen are always there, the unlit ones dark, so the shaders never change. A lamp post or the lit lantern gives 1.55, 1.04, 0.46 over 190 pixels, short of what would wash a pale square under several of them out to white.
- **The sun's shadow.** `face` (with its `shadow` flag), `panel` (with `shadow`) and `shade` put a quad on the `casters` list: a model face at its real corners, a card's standing part where the card stands (its own picture, or a drawing of it without its health bar), with its sway. Three.js draws them into the `DirectionalLight`'s shadow map, `SUN` (1024) by 1024 texels, at the first lit draw of a frame. `Diorama.aimSun` aims the light and fits its shadow camera to the part of the map the screen sees, with room for things up to `SUN_REACH` (256) pixels tall, in texels of a fixed size that move only by whole texels, so shadow edges do not crawl as the camera moves. The shaders read it with Three.js's own `getShadow`, one hard lookup a pixel (`BasicShadowMap`: the soft kinds take five lookups, and frames in the asset lab's browser test ran half again as long). The ground's shadow is worked out at half size by drawing the ground plane with `sunGround` into the ground's shadow picture, where the soft patches over big props' footprints (`contact`) and the ovals under small ones and characters (`blob`) go too; the picture is blurred once, so the ground's shadows are as soft as before. Models and cards read the map for each of their pixels.
- **The shadow lamp.** A light the scene marks with `shadow` (a lit lamp post, the fireplace, the hot forge and the lit hearth after dark) may throw shadows too, and the nearest such light does: it is the first `PointLight`, the only one with a shadow map (a cube, `LAMP` (256) texels a face), drawn only on frames it is lit. So at night the mage throws a long shadow away from the lamp he walks past, and the fireplace throws the room's furniture across the floor. The thing that holds the light (its foot and a radius on the map, in `shadow`) is left out of its own map by `lampDepth`, or the lamp's glass would shadow everything.
- **What is not shadowed.** A card always meets the shadows that fall on it. A model's face meets a light's shadow only when it faces that light: a depth map cannot tell the face's own model from another, and the sun stands behind the scene (shadows fall toward the viewer), so every wall facing the camera would be dark under its own roof. A card stands nearly edge-on to the sun, so the sun's map is read with a bias of a few pixels of height (`sun.shadow.bias`), and the lamp's map a little nearer the lamp (`LAMP_BIAS`): a thing is shaded only by what stands clearly between it and the light. Shadows cross water as they cross grass. With nothing to throw a shadow, the shadow maps are not drawn and not read.

```mermaid
flowchart LR
  look["the look for the hour:<br/>ambient, shadowTint, shadowAlpha,<br/>lean, reach (lightAt)"] --> sky["AmbientLight: the sky,<br/>what is left in the shade"]
  look --> sun["DirectionalLight: the sun or moon,<br/>aimed by aimSun"]
  lamps["Diorama.light: lamps, fires,<br/>windows, shots, the cast"] --> points["16 PointLights: those reaching<br/>the view, the nearest win"]
  lamps --> lamp0["the nearest light marked shadow:<br/>PointLight 0, cube shadow map"]
  casters["casters: model faces and cards<br/>that throw a shadow (layer CASTS)"] --> sunmap["the sun's shadow map, 1024 by 1024"]
  sun --> sunmap
  casters --> cube["the lamp's cube map,<br/>its own holder left out"]
  lamp0 --> cube
  sky --> lit["LIT shaders: ground, models, cards"]
  points --> lit
  sunmap --> lit
  cube --> lit
```

### Ink

Sprites (characters, monsters, card props) keep their own outline from [Ink outlines](#ink-outlines) and get no more. Models are inked by the stage from their shape instead. Their faces wear the bare sprite with its drawn outer outline taken off (`HdView.bareCell`, `stripOutline` in `engine/ink.ts`), so it does not show as a dark band on a face. A second pass draws the ground and the model panels into the ink's own render target: a depth texture and an RGBA8 picture holding each pixel's face normal and which model it belongs to (shader `FRAG_ID`; the ground is model 0). The final shader works on the game's own pixel grid: a two-pixel outline where a neighbouring pixel belongs to another model (or the ground) and is nearer, a one-pixel lighter line at a fold (the same model with a jump in depth, an eave over a wall) and at a crease (the same model where the face turns sharply, a ridge or a corner). The line is a dark shade of the darker side of it, and it is drawn only where the model is what is seen, so a sprite standing in front hides it.

### With no stage

`Diorama.make` gives no stage when Three.js cannot make a WebGL2 renderer or a shader failed (every material is built and checked when the stage is made). Then `hdFor(c)` is always false and nothing of the world is drawn: the screen behind the HUD and the menus stays black, and `main.ts` writes one line at the bottom of the screen, "This device cannot draw the world (it needs WebGL2)." There is no other way of showing the world. `drawWorldHd` also draws nothing while the area's ground picture is not made yet. `main.ts` hides the `#hd` canvas on any frame the stage did not draw (`hd.drew`). A graphics card that cannot draw to a wide-range picture gets an ordinary one. The dev build's `PlayScene.drawAreaMap` (the drive tool's `mapshot`) does not use the stage: it paints the whole area, ground and props, flat onto a canvas of its own.

### Speed

- The props that stand still are the still scenery: their models, cards, shadows and the dark where they meet the ground are sent to the graphics card once and drawn from there every frame (see [Three.js under the stage](#threejs-under-the-stage)). Each frame `drawWorldHd` notes every still prop's id, sprite and place with `HdView.still`, which compares them with what was recorded and makes nothing; only when one differs (a crop ripens, a request changes a prop, a piece of furniture is set down or turned), when the area changes, or when shadows come or go is the scenery recorded again (`HdView.stale`, `HdView.scenery`, with `propShape` for each prop). A prop is moving, and drawn each frame, while it floats or while its tree is being cut. Lit windows (`HdView.windows`, with the ink id the model got when it was recorded), lights and halos (`propLights`) are drawn each frame on top. On `npm run perf`'s phone profile, with the sun's shadow map, this took the town's frame from about 69 ms to 42 ms and the forest's from 99 ms to 42 ms, and the memory a frame makes from about 2 MB to 0.35 MB.
- The vertex lists are typed arrays that are filled anew each frame and only grow (`Batch`), so a frame makes no new ones, and only the part filled is sent. Every quad goes in through `Diorama`'s private `q`, which takes plain numbers and writes them straight into the list, so `card`, `shade`, `blob`, `contact`, `glow` and `face` make no arrays or objects per quad. `HdView.model` lays each face of a model with `face(p, uv, ox, oy, lift, du, dv, glow, sway, fade, id, shadow)`, which places the face's corners and texture and throws its shadow itself; `panel`, which takes ready-made corner lists, is still there for a model's lit windows.
- The fixed atlas is sent to the graphics card whole once. After that only the rectangle round the cells that got a new sprite since it was last sent goes (`fresh` grows `fixedBox`), and nothing when none did. The live atlas sends only the rows and columns its shelves handed out this frame (`Shelves.used`, `Shelves.wide`), and only that part of it is wiped before the next frame; each sheet likewise wipes only the rectangle drawn on it last frame. `Diorama.info.sent` counts the bytes of pictures sent to the graphics card; the frame timer and `npm run perf` show it a frame. With `npm run perf` (2026-12-16, phone profile) the town sends about 200 KB a frame (860 KB before captures were cropped) and the forest about 460 KB (2.1 MB); the frame took 10 to 20% less, though runs vary by about as much.
- Each effect sheet is sent only when something was drawn on it this frame, or once more to wipe what it showed the frame before, and then only the parts drawn on this frame and last frame. `HdView` notes where each drawing call on the sheets lands through a wrapper around their context (`note`): a `drawImage` or `fillRect` gives its rectangle through the context's transform, and any other drawing call (a path, text) counts as the whole sheet. The rectangles are kept as a few patches (`Patches` in `scenes/hdSheets.ts`, at most 8 a sheet): a new one joins one it overlaps, or one whose gap to it is under 64 by 64 pixels, and stays apart otherwise, so two trap runes across the square send two small patches, not the whole sheet between them (ten defenses in town used to send about 3 MB a frame this way). Only those patches are wiped before the next frame.
- A sheet drawn just as it was last frame, over the same part of the map, is not sent at all. `note` also feeds each call to the sheet's `Print`: two running hashes of the call, what it draws from, its numbers, the transform, and the alpha, blending, colour and filter it lands with. A picture counts only if its pixels never change (`unchanging` in `engine/assets.ts`: a loaded image or an inked copy); a canvas drawn on during play, a path, text or a clip spoils the print, and a spoiled sheet is always sent. So a trap rune flickering at 8 frames a second is sent 8 times a second, not 60.
- The sun's shadow map is a fixed 1024 by 1024 picture with one draw call for each list of casters; the ground reads it at half size, and only models and cards read it for every pixel they cover. The shadow lamp's cube map is six draws of the casters at 256 by 256, only on frames a marked light is lit (fires throw shadows only after dark, the room's fireplace always). Each lit pass is one render of the lit scene, which sets up the lights for it. On `npm run perf`'s phone profile in headless software GL the frame times stayed within the run-to-run noise of the old lights.
- Moving props, actors and wards well outside the covered part of the map are skipped, except on the first frame in an area (`warmFor` in `drawWorldHd`, `scenes/play.ts`), when everything is drawn, so every sprite of the area is on the fixed atlas before the mage moves. The still scenery is recorded whole, so every still prop's sprite is on the atlas from the first frame. The shadow picture is half size, and the blurs work at half and quarter size.
- `#hd` draws at the screen's own resolution, but never more than 1600 rows tall (`fit()` in `main.ts`). In the dev build the Cheats menu's Stage size lowers that limit to 768 or 384 rows (`dev.stageRows`), and `main.ts` sizes the canvas again on the next frame when it changes; the player build always uses 1600.

The camera's angle and field of view, the light, the look for each hour and every model's depths are Claude's picks, measured by eye.

## Ground shadows

Shadows are what make a sprite stand on the ground. They are looks only: the rules know nothing about them and nothing is saved. No shadow is drawn art. The [HD stage](#the-hd-stage) throws them from its sun's shadow map, and at night from the nearest lamp's (see [Lights and shadows](#lights-and-shadows)): each model face and each card's own picture (a character's drawn without its health bar) throws one, onto the ground, other models and other cards, and each solid prop and character also gets a soft patch or oval where it meets the ground. So a walking villager's shadow walks, he darkens as he walks into the shade of a building, and a new prop gets a shadow without any work. `src/scenes/shadows.ts` holds only the light they fall by.

```mermaid
flowchart LR
  clock["world.time.minutes<br/>and the area (isIndoors)"] --> light["lightAt(minutes, indoors)<br/>shadows.ts: lean, reach, alpha"]
  light --> begin["HdView.begin<br/>lean times 1.25, reach times 1.5"]
  begin --> cast["model faces and cards<br/>onto the sun's shadow map (Three.js)"]
  cast --> ground["the ground: a half-size shadow picture<br/>with contact patches and ovals, blurred"]
  cast --> things["models and cards:<br/>shaded per pixel"]
```

- **The light** is one direction for the whole screen, and outdoors it swings through the day as the sun crosses behind the scene. `lightAt(minutes, indoors)` gives it as a `Light`: `lean` (how far a shadow leans east for each pixel of height, west when negative), `reach` (how far it falls toward the viewer) and `alpha` (how strong it is). At 6 AM shadows are at their longest and lean west (`SUNRISE_LIGHT`), at 1 PM they are short and fall straight toward the viewer (`HIGH_SUN`), at 8 PM they are at their longest again and lean east (`SUNSET_LIGHT`), fading over the hour after sunset into a fainter fixed `MOONLIGHT`. Roofed areas (`isIndoors`, only the tower's room, listed in `ROOFED`) use the short fixed `INDOORS` light. `set time.minutes 780` in a script shows another hour.
- **What throws none.** A sprite whose shape in `assets/props/shapes.json` is `flat`, `ground` or `decal` throws none (the doormat, the tower room's rug, Tobin's cabbages, the upgrades' rune rug, door runes, spire crystal and chimney, the room's window), and nor does the tower room's picture; `liesFlat` in `scenes/shapes.ts` says which (see [Shapes and models](#shapes-and-models)). A prop whose stage draws nothing throws nothing. Shots in flight and effects have no shadow; a Capling's glob keeps its own `spore-shadow` sprite.

## Ink outlines

Characters, monsters, props and plants are drawn with a dark outline around their outside edge, on top of the line the art already has. The added line is thin and tinted: a dark shade of each sprite's own colours. It is looks only, and it is not painted into the files: the game makes an inked copy of each sprite once, while it runs, so new art gets the same line with no work and the line can be changed for everything at once. Opening the page does not wait for the copies. A sprite's copy is made the first time it is drawn, and the rest are made a few at a time in the background, so most are ready before they are needed.

```mermaid
flowchart LR
  rule["assets/ink.json<br/>color, corners, tint, folders, skip, styles"] --> ink
  imgs["decoded PNGs<br/>engine/assets.ts"] --> set["inkImages (assets.ts), at boot<br/>sets the rule and queues<br/>every image it names"]
  set --> some["inkSome, on a timer<br/>4 ms sittings between frames<br/>until the queue is empty"]
  some --> one["inkOne<br/>the image on one shared scratch canvas<br/>one pixel bigger on every side, read back"]
  one -- "pixels" --> outline["inkOutline (engine/ink.ts, pure)<br/>every clear pixel touching the art becomes ink,<br/>in the style inkStyle gives that path"]
  outline --> copies["inked copies, by path<br/>each an ordinary canvas"]
  copies --> drawable["drawable(path)<br/>the inked copy, or the plain file"]
  drawable -- "named but not inked yet:<br/>ink it now" --> one
  drawable --> gfx["gfx.ts: sprite, cell"]
  drawable --> lab["asset lab: Sprites and Animations tabs"]
  gfx --> play["play scene, shadows, hit flash, talk portrait"]
```

- `assets/ink.json` says what is inked and how. `folders` (`characters/`, `villagers/`, `monsters/`, `props/`, `plants/`) and `skip` (`props/tower-room.png`, which is a whole room, `props/tower-window.png`, which is part of its wall, and the plot soil sheets `props/plot-soil.png` and `plot-soil-wet.png`, whose cells reach their edges so beds join and which draw their own lip) pick the images; tiles, effects and the UI are not inked. The line is `color`, `corners` (true also inks pixels that touch the art only at a corner, a rounder and heavier line; off) and `tint`. A tint of 0 is the flat colour. A tint of 1, which is what everything has, makes each ink pixel a dark shade of the art within three pixels of it, leaving out pixels that are already dark line, so the mage's robe gets a deep blue line, a bush a deep green one and a roof a deep red one. Where the art beside it is all dark line already, the ink is the flat colour.
- An optional `styles` object changes the line for paths that start with a prefix, and the longest prefix wins (`inkStyle`): `"monsters/": { "tint": 0 }` would give monsters a flat black line, `"props/tower.png": { "corners": true }` one sprite a heavier one. Nothing uses it today.
- `inkImages(rule)` sets the rule and queues every loaded image it names; it inks nothing itself. `drawable(path)` inks a named sprite on the spot the first time it is asked for it. `inkSome` works through the queue in sittings of at most 4 ms, 16 ms apart on a timer, skipping any image already inked, until none is left. Each copy is made by drawing the image onto one shared scratch canvas (`willReadFrequently`, since its pixels are read back), running the outline over its pixels, and putting them on a new ordinary canvas, which is the copy. Calling `inkImages` again (the asset lab does when `ink.json` changes) throws every copy away and starts over with the new rule.
- Each inked copy keeps a one-pixel clear border, so a sprite trimmed to its pixels (the buildings) still gets its whole outline. `sprite` draws the copy one pixel up and left, so the art lands where it always did and the outline falls just outside the sprite's box. Nothing about feet points, collision or layout changes.
- `cell` draws the same cell of the inked sheet. A frame's outline stays inside its own cell as long as the frame leaves one clear pixel around itself, which every character sheet does and `tests/ink.ts` checks, so no outline is cut off or shows in the next frame.
- Everything that draws through `sprite` and `cell` gets the outline, so a character's ground shadow and white hit flash are those of the inked sprite. Code that reads `assetImage` (effects, UI) gets the plain file.
- On the [HD stage](#the-hd-stage) sprites stand as cards with these inked copies. A model wears the plain file with its drawn outer outline taken off (`stripOutline` in `engine/ink.ts`: a dark pixel at the edge of the art becomes clear, two passes over, so a line up to two pixels thick goes and lines inside the art stay), and the stage draws the model's outline itself (see [Ink](#ink)).
- `setInk(false)` turns the copies off (the asset lab's before and after). Wes picked the thin tinted line from four options; the base colour and how dark the tint is are Claude's picks.

## Sound

The rules never play a sound. `src/scenes/sound.ts` decides what should be heard and `src/engine/audio.ts` plays it. The play scene owns one `SoundDirector` and tells it what happened each step.

```mermaid
flowchart LR
  ev["A step's events"] --> pick["soundsForEvents<br/>each sound at most once a step"]
  world["The World, read only"] --> feet["footstepAt, footstepSound<br/>by the ground underfoot"]
  world --> amb["ambientSounds<br/>crabs, the cauldron, the sea"]
  talk["The talk box,<br/>letters as they appear"] --> babble["Babbler, babbleAt<br/>the speaker's voice"]
  babble -- "playSound(path, rate)" --> audio
  world --> music["musicFor<br/>area, then hour"]
  world --> amb["ambienceFor<br/>area"]
  ui["Menu input"] --> menu["inMenu, menuOpened"]
  pick --> dir["SoundDirector"]
  feet --> dir
  amb -- "on a live step only" --> dir
  music --> dir
  amb --> dir
  menu --> dir
  tables["assets/audio/sounds.json, music.json, ambience.json, voices.json<br/>file, volume, rate, loop points"] --> dir
  dir -- "playSound(path), playMusic(path), playAmbience(path), setMusicDuck" --> audio["engine/audio.ts"]
  files["assets/audio/sfx, music, ambience<br/>MP3, through the registry"] --> audio
  audio --> buses["sounds bus (with the ambience) and music bus,<br/>master (mute), output"]
```

| Heard | When |
| --- | --- |
| `cast-charge` | `cast-start` |
| `spell-fire`, `spell-water`, `spell-earth`, `spell-wind`, `spell-heal`, then `shape-bolt`, `shape-spray` or `shape-ring` | `spell-cast`: a spell is heard as its parts (`spellSounds`): one sound for each element tag among its effects (two fire runes are one fire sound), then its shape's. A Wall has no shape sound here: it is heard as it rises (`wall-raised`). `shape-spray` is built by `scripts/whoosh.py`; `shape-bolt` is a generated take run through `FILTERS` in `scripts/audio.py` |
| `impact-fire`, or `hit` for any other spell | `shot-burst` |
| `hit`, or `mage-hurt` when it is the mage; `hit-weak` or `hit-resist` | `actor-hurt`; a hit marked `weak` plays a bright crack (`hit-weak`), one marked `resisted` a dull thunk (`hit-resist`). Burning's ticks play `burn-tick` |
| `wall-bank` | `wall-banked`: an Earth wall sets as a sandbank against the tide |
| `shell-block` | `hit-blocked`: a hit bounced off the Shell Crab's shell. A stand-in, built by `scripts/clink.py` |
| `imp-lunge`, `capling-spit`, `shade-slam`, `crab-snap`, `mite-lunge`, `slime-spit`, `moth-dive`, `ram-charge`, `toad-croak` | `monster-strike`: each monster's attack has a sound of its own, picked by its row through `STRIKE_SOUND` in `sound.ts` (a swish, a wet pop, a low slam, pincers snapping shut, the moth's swoop, the ram's charge, the toad's mending croak). The first four are stand-ins, built by `scripts/attacksfx.py` and `scripts/clink.py` |
| `briar-slam`, `briar-call`, `golem-stomp`, `golem-hurl` | `monster-strike` of a boss: each of its moves has its own, picked by the strike's `move` through `MOVE_SOUND` before `STRIKE_SOUND`. `monster-mended` and `monster-called` are silent, heard as their strike |
| `monster-notice`, or `crab-tuck` for a monster with a shell | `monster-noticed`: a monster turns to look, or a Shell Crab shuts itself in as it notices |
| `monster-windup` | `monster-windup` |
| `spit-splat`, or `boulder-land` | `spit-landed`: a glob comes down; one wider than 22 pixels is a boss's boulder and smashes |
| `gate-puff`, or `call-rise` | `monster-arrived` and `monster-fled`: a monster comes in at a gate or runs off; one a boss called (the gate `called`) bursts out of the ground |
| `boss-arrive`, `boss-fall` | `boss-arrived` (a low war horn note) and `boss-fell` |
| `monster-die` | `actor-died` for a monster |
| `mage-down`, `mage-woke` | The events of the same name; `mage-down` also for `day-ended` when he passed out |
| `lock-on`, `lock-off` | The events of the same name. `lock-off` is the same file as `lock-on`, played lower |
| `interact` | The event of the same name |
| `iris-close` | `area-leaving`: the circle closes on the mage as he steps onto an exit. A stand-in, built by `scripts/irissfx.py` |
| `area-change` | `area-changed`, as he arrives in the other area |
| `gather` | `gathered` and `harvested` |
| `sow` | `sown` |
| `furniture-lift` | `furniture-lifted` |
| `furniture-set` | `furniture-moved`, `furniture-returned` and `furniture-tidied` |
| `refuse` | `plot-refused`, `act-refused`, `no-staff` and `rune-locked`: one soft knock for anything asked for that cannot be done |
| `discover` | `spell-discovered`, `rune-unlocked`, `defenses-unlocked` and `town-named` |
| `level-up`, `skill-learn` | `level-up`; `skill-learned` |
| `page-turn` | `spell-hinted` and `story-card` |
| `heart` | `friendship` when points were gained |
| `equip` | `held`: something taken in hand. Setting a hotbar slot (`bar-set`) plays `ui-select` |
| `coin`, `pickup` | `granted` with gold (a sale pays through `grant`), with items; `coin` also for `bought` and `sold`, `pickup` also for `brew-collected`. A step that catches a drop plays `drop-collect` instead of `pickup` |
| `drop-land`, `drop-collect` | `drop-landed` on a piece's first bounce (later bounces are silent); `drop-collected`, a little higher for each catch within `CATCH_RUN` steps of the last (`catchRate`). `dropped` and `drop-pulled` are silent |
| `repair`, `brew-start`, `brew-ready` | `repaired`, `brew-started`, `brew-ready` |
| `eat`, `drink` | `item-used`, by whether the item is eaten or drunk |
| `note-pin`, `progress` | `request-opened` from the board; `request-progress` |
| `request-new`, `request-done`, `request-spoiled` | `request-taken`, `request-done`; `request-failed` for any reason but `closed` |
| `footstep`, `footstep-dirt`, `footstep-cobble`, `footstep-planks`, `footstep-forest`, `footstep-sand` | Every 18 steps while the mage walks, at four slightly different pitches in turn. `footstepSound` picks which by the terrain under his feet (`terrainAtPx`, the same corner grid the ground is drawn from): grass, dirt, cobbles, planks, forest floor or sand |
| `rune-select` | `rune-pressed` |
| `fizzle` | `spell-fizzled` |
| `ui-open`, `ui-move`, `ui-select`, `ui-confirm`, `ui-close` | A menu opened (over the game or over another menu), the cursor moved, something was chosen in a menu that stays open (confirm or a tap: a buy, a volume, a key to change), a menu closed by confirm or by cancel. `menuSound` picks which, and the title screen's menu uses it too |
| `ward-set`, `ward-pulse`, `barrier-rise`, `barrier-break` | `defense-placed`, a ward's `defense-fired` (a trap's plays `impact-fire`), `barrier-raised`, `barrier-broken`. Taking a defense back plays `pickup` |
| `moat-churn`, `moat-dry` | `moat-made`, `moat-dried` (a frost ward's mud moat) |
| `craft`, `ward-spent`, `frost-slow` | `defense-made`, `defense-spent`, `actor-slowed` |
| `door-shut` | `villager-sheltered`: a villager goes indoors for the night |
| `omen` | `night-omen` with the scout (the morning page has the card's sound and dusk the bell). `rested` plays `sleep` |
| `bell`, `wave-horn` | `bell-rang` and `night-started`; `wave-started` |
| `night-won`, `night-lost` | `night-ended`, by its result |
| `day-start`, `sleep` | `day-started`; `day-ended` when he went to bed. A defense night's `day-ended` plays nothing, as the night's own fanfare has played |
| `crab-scuttle` | From the World (`ambientSounds`): every 14 steps of a Shell Crab's own clock while it moves shut (approaching, or walking back home) within 320 pixels of the mage |
| `dazed` | From the World: 12 steps into a shelled monster's `recover` state, as it slumps after its pinch, within 320 pixels |
| `bubble` | From the World: every 96 steps while a brew is on and the mage is in the area with the bench |
| `wave-wash` | From the World: every 288 steps on the beach (`AREA_SOUND`) |

While a defense night is on, `musicFor` plays the `defense-night` track whatever the hour.
| `tree-chop`, `tree-crack` | `tree-cut` plays the chop; `tree-felled` plays the chop and the crack of the trunk giving way |
| `tree-crash` | A felled tree's crown hits the ground, a moment after `tree-felled`. The play scene plays it when `TimberView` reports the fall's crash frame, not from an event |

`ambientSounds(world)` is for things that move with no event of their own. Like the footsteps it reads the World each step and gives each sound at most once. The director plays what it gives only on a live step (`liveSteps` changed, see [The World and the step](#the-world-and-the-step)), so a hit pause, which holds every actor's clock still, does not repeat one.

Talk is babbled. The talk box types a line out at 45 letters a second and owns a `Babbler`, which it tells each step which letters have just appeared. The babbler says at most one syllable per `every` steps of its voice: `babbleAt` turns the newest letter into one of the voice's five syllable files (a vowel is its own syllable, any other letter falls on one by its code) at a pitch that strays from the voice's own by up to `spread`, worked out from the letter and its place, so a line always sounds the same. A space or punctuation says nothing, a line ending in a question mark lifts at its end, and skipping to the end of a line is silent. The voices are rows of `assets/audio/voices.json`, keyed by villager id (`voiceFor`), with `default` for a speaker who has no row; the talk box only needs the speaker's id and the line, whatever the line came from. To give a new speaker a voice, add a row: pick one of the six syllable sets and set `rate` (pitch), `spread`, `volume` and `every` (pace).

Music: `musicFor` picks the area's own track if `AREA_MUSIC` lists one (the forest has `forest`, the mine `mine`, a gentle, curious piece of kalimba and marimba over a low string drone, the tower's room the calm `home` theme), otherwise the town's day track (so the beach plays the town's music: it has no track of its own, only the `wave-wash` above), or its night track from 8 PM to 6 AM (placeholder hours, read from the clock in `world.time`). Asking for the track that is already playing does nothing, so the director asks every step. A change of track fades over about a second. While a menu is open the music drops to 45%. The title screen is not in play and has no World to ask, so `TitleScene` calls `titleSounds` each step instead: it asks for the `title` track (a calm night piece) at full level, and plays the menu's move and confirm sounds. Starting or continuing a game hands the music back to the director, which fades to the town's track.

Ambience: some places have a steady noise of their own that loops under the music. `ambienceFor` gives it from `AREA_AMBIENCE`: the tower's room has `hearth`, the fire crackling, and everywhere else has none. Its rows are in `assets/audio/ambience.json` (a file and a volume; the whole file loops). The director asks for it every step with `playAmbience`, like the music, and the title screen asks for none, so leaving a game for the title stops it.

`engine/audio.ts`:

- Most browsers will not let a page make sound before the player presses a key or touches the screen. `initAudio()` (called at boot) creates the `AudioContext` straight away, decodes every file under `audio/sfx/`, queues the music that was asked for and asks the browser to run it: where the browser allows sound at once the title's music plays as the page opens, and elsewhere it plays from the first key press or touch with nothing left to decode. Short sounds asked for while the context is not running are dropped. `playSound` also starts nothing while sound is muted or the master or sounds volume is at 0; the request is logged as not heard. A track is decoded the first time it plays.
- `playAmbience(path, volume)` is a second looping channel beside the music, for the ambience. It plays the whole file round and round on the sounds bus, so the sounds volume sets how loud it is, fades in over about half a second, fades out when another is asked for or `null`, and asking again for the one playing only changes its volume. It is decoded the first time it plays, and one asked for before the first key press or touch starts then. `scripts/audio.py` builds such a file so that its end runs into its start.
- Every build but the one-file one keeps the MP3s as files beside the page, so a track is downloaded only when it first plays. The one-file build holds them as data URLs, which `assetBytes` (in `engine/assets.ts`) decodes without a fetch, since a claude.ai page may not fetch a data URL.
- Once a music track or an ambience has faded out, its decoded sound is let go (`release`): a minute of music is about 20 MB once decoded, so only what is playing stays in memory. Asked for again, it is fetched (from the browser's cache) and decoded anew. The short sounds stay decoded.
- A track loops between the `loopStart` and `loopEnd` seconds in `music.json`. `scripts/audio.py` writes those and builds the file so that what follows the loop's end is what follows its start.
- Audio rests while the tab is hidden. M mutes everything; the choice is not saved yet.
- The player's three volumes (everything, music, sounds) come from the options menu. `setVolumes()` sets them on the master, music and sounds buses, under the mute and the menu duck, and `applyVolumes()` in `scenes/sound.ts` hands the stored ones over at boot.
- Every request is logged with whether it could be heard, and `audioState()` reports the log, the music, the ambience and the output level. The dev hook, `npm run drive` and the tests read that. In Node there is no `AudioContext`, so requests are logged and nothing plays.

Sound is not part of the World and nothing about it is saved. The director only reads the World; `tests/sound.ts` checks that a game with sound and one without stay identical.

## Where each system plugs in

The systems still to be built each have a file, a slot in the World and a line in `stepWorld` already, so adding one does not mean editing the shared files.

| System | Its rules file and World slot | Its tables | Also touches |
| --- | --- | --- | --- |
| Runes and spells (built) | `runes.ts` and `spells.ts` (`world.spells`), `readRunes` and `stepSpells` | `data/runes.ts`, `data/spells.ts` | `effects.ts` for a new tag or effect field |
| Day loop and save (built, see [The day loop](#the-day-loop) and [Saves](#saves)) | `time.ts` (`world.time`), `stepTime` | | Read `day-started` for morning work and `phaseOf(world.time.minutes)` for the time of day. Add an `UPGRADES` step in `save.ts` when bumping `WORLD_VERSION` |
| Villagers and talk (in, see [its section](#villagers-and-talk)) | `villagers.ts` (`world.villagers`), `stepVillagers`; `talk.ts`, `stepRemarks`, `stepTalk` | `data/villagers.ts` | `overlays/talk.ts`, opened from the `talk` event. `giveHint` in `runes.ts` when a line hints at a spell (nothing calls it yet) |
| Forest and gathering (in) | `bag.ts` (`world.bag`), `stepBag` (clears the trip's haul at home), `gather.ts`, `stepGather` | `data/items.ts`, `data/plants.ts` | A new area is a file in `areas/` and one line in `areas/index.ts`; exits join areas. A new gathering spot is a prop with a `plant` |
| Monsters and hit feel (built) | `monsters.ts` and `hitFeel.ts` (`world.monsters`), `stepMonsters`, and `stepHitPause` at the top of `stepWorld`, after `stepCrossing` | `data/monsters.ts` | Monster hits go through `landEffect`. Every `Intent` press is kept through a hit pause. A new press must be kept in `stepHitPause` too, and the record of presses in `tests/monsters.ts` will not compile until it is listed there. Another system that knocks the mage out, ends a knockout or takes monsters off the map asks `knockOut`, `settle` (`hitFeel.ts`) or `removeMonsters` (`monsters.ts`) and does not write those fields itself |
| Sound | None: `scenes/sound.ts` reacts to events in `PlayScene.onEvents` | `assets/audio/sounds.json`, `music.json`, `ambience.json` | A new event's sound is one case in `soundsForEvents`; an area's track is one entry in `AREA_MUSIC`, and its steady noise one in `AREA_AMBIENCE` |
| Requests and rewards (in, see [its section](#requests)) | `requests.ts` (`world.requests`), `stepRequests`, which runs after everything it watches | `data/requests.ts` | A new request is a row of `ROWS`, a new daily job a row of `DAILY_ROWS` (with `waitsFor` if it reuses a week request's prop). A prop it changes needs `stages`; something a later system does for a request reports it with `noteDeed` |
| Alchemy, repair and store (in, see [its section](#the-store-the-alchemy-bench-and-eating)) | `tower.ts` (`world.tower`), `stepTower`, with `store.ts`, `alchemy.ts` and `consume.ts` | `data/recipes.ts`, `data/repairs.ts`, `data/items.ts` | A new thing a menu can ask for is one more `Act` in `intent.ts` and one case in `stepTower`. A new food or potion is an item row with `consume` and `use`. Brewing is timed by `gameMinutes(world)`, so it follows whatever moves `world.time` |
| The garden (in, see [its section](#the-garden)) | `garden.ts` (`world.garden`), `stepGarden`, after `stepGather` and before `stepRequests` | `data/crops.ts`, the seed rows of `data/items.ts` | A new crop is a row in `CROPS` and a seed item with `hold: 'sow'` and a buy price; its pictures are files under `assets/`. Another area that takes plots goes in `GARDEN_AREAS`. A new spray or ring with an `earth` or `water` effect works in the garden with no new code |
| Moving the furniture (in, see [its section](#moving-the-furniture)) | `furniture.ts`: `stepFurniture` runs first in `stepTower` with the keys as asked, and `carryIntent` in `stepWorld` keeps them from every other system while a piece floats; its state is `world.tower.layout` and `world.tower.held` | | Another movable piece is a prop wrapped in `piece()` in `areas/tower.ts`. Anything that asks where a prop stands goes through `areaIn` (or `areaHere`), not `areaOf`, or it will see the room as it first was and the piece in the air still standing. A new key read in play is turned off in `carryIntent` if it must not act while a piece floats. Something else that should end the spell calls `letGo` |
| The mine (in, see [its section](#the-mine)) | `mine.ts` (`world.mine`), `stepMine`, after `stepLessons`; a rock's chips are in the per-prop records of `world.areas.mine`; `enterFloor` from `stepCrossing` | `data/mine.ts` (`ROCKS`, `BANDS`), the `chip` of the earth effects in `data/spells.ts`, the room pieces in `areas/mineRooms.ts` | A new kind of rock is a row in `ROCKS`; a new group of monsters is a band in `BANDS`; a new room is a piece in `ROOMS`. Any new effect with a `chip` breaks rock with no new code |
| Wood cutting (in, see [its section](#wood-cutting)) | `timber.ts`, `stepTimber`, after `stepGarden` and before `stepRequests`; its state is in the per-prop records of `world.areas` | `data/trees.ts`, the `cut` of the wind effects in `data/spells.ts`, the wood row of `data/items.ts` | A new kind of tree is a row in `TREES`, a layout file under `assets/props/trees/` and `tree` on its props. Another area whose trees can be cut goes in `TIMBER_AREAS`. Any new effect with a `cut` cuts trees with no new code |
| Lasting states (in, see [Lasting states and reactions](#lasting-states-and-reactions)) | `states.ts`, `landElement` from `landEffect`, `stepStates` right after `stepSpells`; `world.states` | `STATE_STEPS` and the numbers in `states.ts`, `burns` on a monster's row | A new state is a `StateId`, a row in `STATE_STEPS`, its cells in `landElement`, and a look in `STATE_LOOK` (`worldFx.ts`) |
| Learning shapes (in, see [Runes and the grimoire](#runes-and-the-grimoire)) | `lessons.ts`, `stepLessons`, after `stepTimber` and before `stepDrops`; Fen's lesson in `storyTalk`; the shapes learned are `world.spells.shapes`, the stone's state its prop stage | `START_SHAPES` in `data/spells.ts`, `story.ringLesson` in the script | Another teacher calls `learnShape(world, events, shape, from)` and adds its `from` to the `shape-learned` event |
| Drops (in, see [its section](#drops)) | `drops.ts` (`world.drops`), `stepDrops`, after `stepTimber` | none | Anything new taken from the world (a new monster's drop, a new kind of gathering, a new crop) calls `spill()` with the spot it comes from and, when someone takes it by hand, where they stand, instead of `grant()`. Rewards handed over by a villager, the store, the bench or the order book still go through `grant()` |
| Tower upgrades (in, see [its section](#tower-upgrades)) | `upgrades.ts` (`world.tower.upgrades`), `stepUpgrades` at the top of `stepTower`, `order` for the `order` act | `data/upgrades.ts` | A new upgrade is a row, what it gives is a helper in `upgrades.ts` read where that rule lives (as `brewTime`, `gatherBonus`, `regenSteps`), and its looks are a prop with `upgrade` in `areas/tower.ts` and one in `areas/hill.ts` |
| Defense night (in, see [its section](#the-defense-night)) | `defense.ts` (`world.defense`), `stepDefense`, which runs before the villagers and the monsters | `data/wards.ts`, `data/waves.ts` | A new defense is a row (a kind of `trap`, `ward` or `barrier`), an icon and a sprite in `assets/defenses/defenses.json`. A new wave is a row of a raid, and a new raid is an entry of `RAIDS` with a `card.scout-<id>` and a `card.dusk-<id>` in the script. A new field directly under `world.defense` needs no save upgrade (`newDefense()` fills it) |
| The story (in, see [its section](#the-story-and-the-first-week)) | `story.ts` (`world.story`), `stepStory` after the clock and `storyAfter` after everything it watches | `data/story.ts` | A new beat is a row in `INTRO` or `DAYS` and one case in `storyAfter` for what ends it. A line a villager says is a row of `LINES` handed back by `storyTalk`, with its words in the script. Any new text is an entry of the script (see [The script](#the-script)). A villager who should lead needs a path in `PATHS` |
| Ink outlines | None | | `assets/ink.json`: a new folder of sprites goes in `folders` a picture that is not a sprite in `skip`. A new sheet keeps one clear pixel around each frame |
| Ground shadows | None: `HdView.begin` reads the light for `world.time.minutes` and the area from `lightAt` | | `scenes/shadows.ts`: a roofed area goes in `ROOFED`. A new kind of character throws one through the `shadow` and `blob` options of its `drawn` line in `drawWorldHd`. Whether a prop throws one comes from its shape in `assets/props/shapes.json` |
| The HD stage | None: `PlayScene.drawWorldHd` reads the World each frame | `assets/props/shapes.json` | A new prop sprite needs its entry in `shapes.json` (`tests/shapes.ts` fails without one), and a `model` its hand-made model in `MODELS` (`scenes/hdModels.ts`). A new kind of character or thing that stands is one `drawn` line in `drawWorldHd`; something new on the ground or over the world is drawn on the matching sheet there (`lit`, `shining` or `front`) |
| Touch controls | None | | `scenes/touch.ts`, `scenes/layout.ts`, `scenes/controls.ts`, `scenes/hud.ts`, `engine/input.ts` |

A new event is one line in the `GameEvent` union. A new overlay is one file in `scenes/overlays/`. A change to a shared shape (`World`, `Actor`, `Intent`, `Effect`, `Area`) should bump `WORLD_VERSION` when it changes what a save holds.

## Verification tools

Three ways to check what the game does without a person at the keyboard. All three run the same small script language (`src/dev/script.ts`): `walk <dir> <steps>`, `wait <steps>`, `cast` (`cast <shape>` presses a shape and cast in one step, as a flick of the touch cast button does), `dodge`, `rune <n>`, `shape <bolt, spray or ring>`, `clear`, `interact`, `sleep` (only works at the bed, and skips the question), and the edits `face <dir>`, `tp <tx> <ty>`, `area <id>` (put the mage where an area starts him; `area mine` starts him on a fresh first floor), `floor <n>` (put the mage at the ladder of a fresh floor `n` of the mine, as the mouth or the lift would), `day <n>` (move the calendar on), `clock <h:mm>` (24-hour; `clock 0:59` is a minute before passing out), `mana <n>`, `xp <n>`, `hint <spell>`, `job <request>` (open a request as its morning would, even a daily job the morning did not pick), `learn <skill>` (ask to learn a skill, as the grimoire's Skills page does), `take <request>`, `track [request]` (follow a taken request in the quest tracker, as the quest log does; none is the story's goal), `deed <name>`, `stage <area> <prop> <n>` (a prop in the stage a request would leave it in), `give <item> <n>`, `make <trap, ward or barrier>`, `place <trap, ward or barrier>` and `lift` (ask the rules as the Craft tab and the hotbar do), `hold <slot or item>`, `next`, `last` and `bar <item> [slot]` (the hotbar: take a slot in hand, step along it, put food on it or take it off, or with a slot from 1 to 6 put any item that can be held in that slot), `calm` (monsters stand still; `calm off` wakes them), `monster <row> <tx> <ty>` (stand a monster at a tile position in the mage's area, as `dev:1`, `dev:2` and so on; the tests that need a fight in the town use it, since no monster lives there) and `set <path> <number>` (write a number into the World, as in `set time.minutes 1080` to make it evening) and `pickup` (every piece of a drop lying in the mage's area straight into the bag, see [Drops](#drops)). For the store and the bench: the edits `gold <n>`, `give <item> [n]` and `pass <minutes>` (move the clock on, across midnight if need be), and `buy <item>`, `sell <item>`, `repair`, `brew <recipe>`, `collect`, `use <item>`, `quickset <n> <item>`, which ask the rules as the menus do, and for the tower room's furniture `move <prop> <x> <y> [face]` (stand a piece at a spot in map pixels, brought onto the room's grid, without floating it there) and `tidy` (put every piece back); the floating spell itself is driven with the keys, `interact`, `lock`, `cast` and `dodge`, and `quick <n>`, which presses a quick-item key. For the tower upgrades: `order <upgrade>` asks the rules as the order book does (only works at the book), and the edit `upgrade <id>` puts it on order as of yesterday, so it is built on the next step. Sixty steps are one second. The week bot (below) plays without a script.

```mermaid
flowchart LR
  script["script text<br/>walk e 60; rune 1; cast; wait 40"] --> parse["dev/script.ts<br/>parseScript, runOps"]
  parse --> play["play(world, text)<br/>in Node tests"]
  parse --> sim["npm run sim<br/>scripts/sim.ts"]
  parse --> hook["window.spellhaven.run(text)<br/>dev/hook.ts, dev build"]
  play --> sw["stepWorld"]
  sim --> sw
  hook --> ps["PlayScene.step"] --> sw
  drive["npm run drive<br/>scripts/drive.ts, headless Chromium"] --> hook
  drive --> png["shots/*.png"]
  e2e["tests/e2e.ts"] --> drive
  week["npm run week, tests/week.ts<br/>dev/week.ts: playWeek"] --> bot["dev/bot.ts: Bot<br/>an Intent a step"]
  bot --> sw
```

| Tool | What it is for |
| --- | --- |
| `play(world, text)` | Writing a test as a short script and asserting on the events and the World |
| `npm run sim -- "<script>"` | The rules alone, from a terminal: prints each event with its step and a one-line summary. `--map` prints the area as text, `--json` the World, `--seed n` picks the seed, and `--game` starts as New game does (the story's arrival) instead of the plain world |
| `npm run drive -- "<script>"` | The real dev build in a headless browser, with the game's clock stopped so every run is the same; it then draws only when a call may have changed the screen, and `shot` asks for a frame itself. Adds `shot <name>` (saves `shots/<name>.png`), `mapshot <name>` (saves a picture of the whole area the mage is in, ground and props, which is how to look at a map's roads at once), `state`, `map`, `pause`, `bag`, `grimoire`, `requests`, `craft`, `ui <confirm, cancel, up, down, left, right>`, `tap <x> <y>`, `drag <x1> <y1> <x2> <y2>` (press at one point, move, and let go at another, as dragging an item in the bag screen), `debug`, `title` (go to the title screen), `newgame` (start as New game does, with the story on), `keys <code> ...` (one step of menu input with those key codes pressed, which is how to type on the naming screen), and real fingers: `touch <x> <y> [steps]`, `press <button> [steps]` (a touch button by id: `cast` is also the use button, and `clear` is only there with runes pressed), `flick <button> <dir>` (a finger down on a button that slides 24 game pixels a way, n, nw, w and so on or an angle in degrees, 90 up and 180 left, and lifts), `fingerdown <button> [dir] [px]` and `fingerup` (a finger left down on a button, slid px game pixels a way if given, to look at what shows while it is held, then taken up), `stick <dir> <steps>` and `live <n>`, which send pointer events to the canvas and step the game through `readControls()` as play does. `--size 844x390` gives a phone held sideways. And `audio` (prints the music and the sounds asked for). Needs `npm run build` first |
| `npm run week` | The first week played through by the bot, for checking the week's numbers (what each day earns, which requests get done, how the night goes) without a person at the keys. Prints a line a day and one line per defense night (its day, the result, the inn's health, monsters killed, defenses set so far, damage to the mage and knockouts). `--seed n` picks the seed, `--hands n` the player, `--lazy` a player who does not prepare, `--log` every note the bot made |
| `window.spellhaven` | The same hook from the browser console in the dev build: `world`, `step(n, intent)`, `run(script)`, `reset(seed)` (a plain world), `newGame(seed)` (the story's arrival), `manual(on)`, `redraw()` (draw the next frame while the clock is stopped), `describe()`, `map()`, `pause()`, `bag()`, `grimoire()`, `requests()`, `craft()`, `ui(input)`, `overlays()`, `fx()`, `notes()`, `toasts()`, `live(n)` (steps through the real input path), `finger(at, steps, to)` (a real touch on the canvas), `touchButtons()`, `audio()` (whether audio is running, the music, the output level and the last sounds asked for), `mute()`, `timing(on)` (the frame timer), `stage(rows)` (the most rows of pixels the HD stage is drawn at, as the Cheats menu's Stage size; 1600 by default), `stageInfo()` (the stage's draw calls, triangles and textures, and the bytes of pictures it has sent to the graphics card so far), and for scenes and saves `scene()`, `title()`, `leave()`, `saved()`, `clearSave()` |
| The dev overlay (` key, dev build) | The hitbox view drawn over the world (`src/scenes/devBoxes.ts`, with a legend of its colours bottom left): what blocks walking, exits, every actor's feet, every actor's hurt box and the centre dot a monster's hit must reach, a prop's hit box where it has one (the same orange outline), each shot in flight as the box that must meet a hurt box, where the spell being cast will land (a shot's line, a spray's or a ring's circle) or the aim-assist cone when he is not casting, the ring a monster's lunge, slam or glob will hit inside during its wind-up and strike, and a line to the aim lock's target. Plus where the game is and the last eight events. The asset lab's test ground shows the same boxes with its Hitboxes switch |

`npm run perf` measures how fast the real build runs (`scripts/perf.ts`; run `npm run build` first). It opens the built page, served over http with its files (`scripts/serve.ts`), in headless Chromium on two profiles: desktop, 1280 by 768 at one device pixel a pixel, and phone, 844 by 390 at three with the processor slowed four times, which is about a mid-range phone. On each it sets up fourteen scenes through the dev hook with seed 1 (`title`, `town-stand`, `town-walk`, `town-dodge` (walking east holding the dodge key), `town-defenses` (ten defenses set down round the square at noon on day 5: four frost wards, three traps, three barriers), `town-night-defended` (the same ten on the night of day 7, its first wave come in), `town-dusk`, `town-night` (half past eleven at night on the square, the lantern lit, every lamp near the view lit), `town-night-fight` (the night of day 7 with no defenses, its first wave come in), `hill`, `forest-walk`, `tower`, `beach-walk` (walking east on the beach), `town-bag`), then lets the game run on its own clock for a few seconds per scene while it takes the numbers. A scene's `then` part is run a command at a time after its `setup`, shutting any card or cutscene first (the morning's omen, the dusk look at the gate), because the world stands still under one. For each scene it prints the frame's script time (mean and 95th percentile), the same again with the canvas made to finish its drawing inside the frame (`+paint`), canvas calls a frame (pictures, rectangles, text), KB allocated a frame, garbage collections a second, the share of frames that came more than 20 ms after the one before, the functions where the time goes and the ones that allocate most, and the KB of pictures sent to the graphics card a frame (`stageInfo().sent`). For each profile it prints the page's size and the time from opening the page to the first frame the game could draw, with where that time went. `--only <scene>` (a name or its start), `--profile desktop|phone`, `--top n` (lines of "where the time goes"), `--ms n` (how long each measurement runs), `--file <index.html>` (another build) and `--json <file>` (the numbers as a file, to compare two builds). Headless Chromium draws without a graphics card, so the numbers are for comparing one build with another on the same machine, not for what a player's device will show. To time the game on a real phone, open the dev build there and turn on the Cheats menu's frame timer (see [Playtest menus](#playtest-menus-snapshots-and-moments)): it shows, top centre, a line `<fps> fps  <avg> ms  worst <ms>  gap <ms> (code <ms>)  steps <n>`: the frames drawn a second, the average and worst script time of a drawn frame, the longest wait between two drawn frames in the last second with the script time of the frame that ended that wait, and the most steps one frame took. It times the steps and the drawing of each frame, not the graphics card's own work, so a long gap with a small code time means the hold-up is outside the game's code (the graphics card, the browser, touch handling). The dev hook's `timing(on)` switches it too.

```mermaid
flowchart LR
  build["dist/index.html<br/>npm run build"] --> perf["npm run perf<br/>scripts/perf.ts, headless Chromium"]
  perf --> profiles["desktop and phone profiles"]
  profiles --> scenes["ten scenes set up<br/>through window.spellhaven"]
  scenes --> measure["the game on its own clock:<br/>frame times, canvas calls,<br/>CPU and allocation profiles"]
  measure --> out["a table per profile,<br/>and --json for comparing builds"]
```

**The week bot.** `src/dev/bot.ts` is a player made only of intents: class `Bot` reads the World as a player reads the screen and answers with one `Intent` a step through `stepWorld`, and never edits the World. It finds paths round props on a grid of 8 pixel cells, travels between areas through the exits, talks, uses props, asks the menus' questions (buy, brew, make, take a request), casts at things, and fights (`fightStep`: it locks on, checks line of sight with `sees`, walks to a spot a shot would reach from with `vantage`, dodges a wind-up (a boss's by the move it is making), backs off with `awayFrom`, and eats or drinks when low). It picks its spell by the foe, as a player reading the pip over its head would: `fightStep` is handed `Shot`s (runes, or runes and a shape) and `worth(row, foe)` counts what each takes off this foe as the rules do (its bite and the weak and resisted elements). Of the bolts that reach and give at least half the best damage for their mana, it casts the cheapest that finishes the foe, or else the one that takes most off it; short of mana it waits for one that suits the foe rather than spend it on one that barely marks it. It holds its mana while a Shell Crab's shell is shut, lets go of a lock on a boss or a shut shell it has turned from sooner, and `vantage` remembers for a while the spots that looked like a clear throw and were not (`noGood`), and squares up to its path when caught on an edge. One bot step is one live World step: a hit pause is stepped through before it returns. `new Bot(world, hands)`: a `hands` other than 0 makes it pause for a blink now and then in a fight, decided by its own dice and never the World's random numbers, so each number is a slightly different player. `src/dev/week.ts` gives it the week: `playWeek(bot, options)` plays from New game to the morning after day 7's defense night, following the story's beats and each day's requests (it makes and sets defenses on day 3 and 4, holds the inn on day 4, and does it again for day 7), and returns a report. On a night it fights first whatever is on it (a boss only within 80 pixels: a boss is slow, so it deals with what is at the door first), then the monster nearest the door, leaving a shut shell for last; `SHOTS` in `week.ts` is every element as a bolt, single and doubled, with the fireballs first. It does the daily jobs too: `chores()` hears out each villager with a job to ask and casts the town's spell chores, `handIns()` hands over what a taken job wants once the bag holds it, and `hunting()` sends the day's forest trip on to the far clearing while a hunting job is open. At the end of days 2, 3, 5 and 6, before bed, `orderUpgrade()` walks to the order book and orders the first upgrade in table order it can pay for while keeping back 30 gold (70 before the bench is mended), if nothing is on order and Isolde is taking orders; the lazy player orders none. A measurement, not a target: with `npm run week -- --hands 0` (2026-12-18, 6 minute day) the bot goes to bed on days 2, 3, 5 and 6 between 2:51 and 6:31 PM on the game clock with the jobs and the upgrades (day 5's is the late one: it brews and orders the stew pot; it orders the mana crystal on day 6, two upgrades in the week), so its day's work takes three to four of the six real minutes. It does 18 of the 21 requests it met (the week's ten and the daily jobs it was asked). Its nights, measured again with the raids (2026-12-19, seed 1, `--hands` 0 to 7): every prepared player holds day 4 with 694 to 1000 of the door's 1000 HP left and day 7 with 623 to 986; of the unprepared (`--lazy`), 6 of 8 hold day 4 and 4 of 8 day 7 (see [The defense night](#the-defense-night)). Per day: when and how it ended, gold, XP, the lowest HP and mana, damage taken, casts, kills and the requests settled; then the requests done and missed, spells found, hearts, and each night in order (`nights`, a `NightReport` each: its day, result, the inn's HP left, monsters killed, defenses set so far, damage to the mage, knockouts; `night` is the last). On days 5 and 6 a player who prepares also cuts trees by the forest path with Gust (`chop`) for the wood the root barriers cost. Whatever it takes from the world lands on the ground first, so after a fight, a gathering or a felling `collect()` walks within reach of the pieces lying nearby and waits for them to fly in, unless a monster is close. The option `lazy` is a player who sets no defenses, brews nothing and buys no food; `lastDay` stops after that day and `watch` sees every step's events (the Jump to menu keeps its points through it, see [Playtest menus](#playtest-menus-snapshots-and-moments)). `scripts/week.ts` prints the report, and `tests/week.ts` holds the prepared player to it.

`npm run drive` also drives the [asset lab](#asset-lab): `lab <tab> [entry]` opens it (`lab close` leaves), `labstep <n>` advances it, `labcast <spell>` casts a spell in its test ground, `labview zoom=3 bg=dark dir=south` sets the view (`labview boxes=true` turns the test ground's hitboxes on), and `labset <file> <path> <value>` tweaks a value. While the lab is open, `shot` saves the whole page with its panels.

For a person playtesting the dev build by hand there are two menus as well: Jump to on the title screen starts from a kept moment, a snapshot (a prepared moment such as the mine's sixth floor or the bell of a raid), the end of the arrival, any morning of the first week or the evening before each defense night, and Cheats in the pause menu jumps from inside a game, keeps, copies and pastes moments, gives gold, items and unlocks, moves the clock, sleeps, goes to any area, calms the monsters, runs the game at up to 8x, dashes by itself, draws a lighter stage and shows the frame timer. A PR's preview page opens straight in the snapshot its build names. See [Playtest menus](#playtest-menus-snapshots-and-moments).

The player build has none of the hook and neither menu. `src/dev/ascii.ts` holds the text map and the one-line summary. On the map `g` is a gathering spot that can be picked and `,` one that is growing back and `o` an obstacle, and the ground is `.` grass, `:` dirt, `=` cobble, `~` water, `%` forest floor, `_` floorboards and `-` sand; the summary starts with the step, the day and the time and ends with what is in the bag and the open requests with their counts (a `*` marks one he has taken), then the bench (empty, brewing with the minutes left, or ready) and the quick slots, and in a guided game the story's beat and the town's name. The script language also has `name <text>`, which names the town as the naming screen does.

## Asset lab

`src/dev/lab/`, dev build only. One screen to look at every sprite, character animation, spell effect, model and sound the game ships, to tweak the numbers kept beside them, and to try spells in a playable test ground. Open it with F2 or by adding `#lab` to the address (`#lab/fx/lock-on` opens one entry, `#lab/play/fx:campfire` the test ground with a world effect); F2 goes back to the game where it was left.

![The asset lab on the Effects tab](media/lab.png)

The lab names no asset. `catalogue.ts` sorts what the asset registry holds into five lists (the sixth tab is the test ground, below), so anything dropped under `assets/` shows up on the next build:

| Tab | Lists | Found by |
| --- | --- | --- |
| Sprites | Every PNG, by folder. A folder heading shows the whole folder at once | The file extension |
| Animations | Each clip of each character sheet, in all its directions or one | A JSON file with a `cell` size and clips that name a `sheet` (the layout of `characters/mage/mage.json`) |
| Effects | Each entry of the effect table | JSON entries with `file`, `frameWidth`, `frameHeight` and `frames`, that `game/fx.ts` also knows |
| Models | Each model file, and each shape of one that has several (the trees) | `.glb` paths under `models/` in the registry |
| Sounds | Each entry of a sound table, and each audio file no table names | JSON entries whose `file` or `files` name audio, and `.mp3`, `.ogg`, `.wav` paths in the registry |

```mermaid
flowchart LR
  reg["engine/assets.ts<br/>assetPaths, assetDataPaths, assetData"] --> cat["catalogue.ts<br/>buildCatalogue: sprites, clips, effects, sounds"]
  cat --> scene["LabScene (lab.ts)<br/>draws on the game canvas"]
  cat --> panels["Side panels (DOM)<br/>lists, view controls, settings"]
  panels -- "setAt: edits the object in place" --> json["the JSON objects the game reads<br/>effects.json, mage.json"]
  json --> scene
  json -. "same objects" .-> game["PlayScene, game/fx.ts"]
  panels -- "POST /__lab/save" --> save["scripts/labSave.ts<br/>npm run dev only"]
  save -- "formatLike: same layout, one-line diff" --> disk["assets/**/*.json"]
  panels -- "Copy JSON" --> clip["clipboard, on a built page"]
  hook["window.spellhavenLab<br/>npm run drive: lab, labstep, labview, labset"] --> scene
```

- `LabScene` is a `Scene` like the play scene, so it draws on the same canvas at whole-pixel zoom. Effects are drawn by the game's own `drawFrame` and `fxFrame`, so what the lab shows is what play shows. Character frames come from `clipFrame` in the catalogue, which repeats the arithmetic of `PlayScene.drawMage` (at the art's own size: the lab leaves out the mage's `scale`); `tests/lab.ts` holds the two together.
- An effect can be played with the mage standing in (feet or staff tip on the anchor), flipped, turned, slowed, stepped a frame at a time, and with other effects playing along in step (the cast circle's two layers). Marks show the anchor, the feet point and the frame box.
- The settings panel is built from the entry's own fields: every number, switch and text gets an input. A field another stream adds (a scale, a volume) appears with no change here. A tweak is written into the object the game already holds, so it also shows in play until the page reloads. A tweak that makes an effect's layout run off its sheet is called out.
- Saving: under `npm run dev`, "Save to file" posts the whole JSON file to `/__lab/save` and `scripts/labSave.ts` rewrites it in the layout it already had, so the diff is the tweak. The endpoint writes only JSON files that already exist under `assets/`. A built page has no server, so there the button is off and "Copy JSON" gives the file's text.
- The view controls of every tab but Sounds have an Ink row: `outline` shows sprites and clips with their [ink outline](#ink-outlines), as the game draws them, or as the plain files; `heavy` and the colour box change `assets/ink.json` and re-ink everything at once, and Save writes that file. `labview ink=false` does the first from a drive script, and `labset ink.json tint 0` reaches the rest.
- The Models tab draws the file as it is, with the canvas rather than the stage: the model turning, seen from the stage's own angle, each face wearing its piece of the sprite and darkened or lightened by its shade, or (Show: on its sprite) the sprite with every face's edges drawn over it where the stage puts them from the front, which is where each corner lands on its own pixel, and the foot point marked. Turn stops and starts it; `labview fitted=true` shows it on its sprite from a drive script.
- The Sounds tab lists the rows of `audio/sounds.json` and `audio/music.json` and plays a file with a plain `Audio` element at the `volume` and `rate` its row gives it, not through `engine/audio.ts`, so a track's loop points are not heard there.
- What is not editable: anything kept in code and not in a JSON asset (the one-frame villagers' and monsters' feet point in `characterView.ts`, the content tables in `src/game/data/`), and colours or scale, which no asset has a field for.
- `window.spellhavenLab` is the lab's hook: `open(tab, entry)`, `close()`, `isOpen()`, `list(tab)`, `step(n)`, `view({...})`, `set(file, path, value)`, `dirty()`, `save(file)`, `state()`, and for the test ground `cast(spell)`, `world` and `log()`.

### The test ground

![The lab's test ground after casting Steam](media/lab-ground.png)

The Test ground tab is the game itself, played with the game's keys, for trying rune combinations and watching the casting animations, effects and sounds together. It is a second `PlayScene` with its own World, so the game the lab was opened over is not touched. `playground.ts` sets that World up and tends it between steps, the way the dev script's edits do; the rules are unchanged. Its Hitboxes switch draws the dev hitbox view (`scenes/devBoxes.ts`, the same one the dev overlay draws in the game) over the test ground, with the legend of its colours in the panel: feet, hurt boxes, shots, spell areas, monster reaches and the aim lock. The State and events button toggles the dev overlay's text there. In the Animations tab, a monster's sheet is drawn with its feet box (yellow) and hurt box (orange) on the foot point when Marks is on.

```mermaid
flowchart LR
  new["newRange()<br/>town, every rune unlocked,<br/>both rune slots open,<br/>three dummies and a hurt villager"] --> scene["PlayScene<br/>its own World"]
  keys["readControls()<br/>every 60 Hz step"] -- "mergeControls: presses kept<br/>until the next game step" --> step["LabScene.stepGround<br/>once per game step, slower in slow motion"]
  list["Spell list (every spell under each shape)<br/>spellPresses: shape, runes, then cast"] --> step
  step -- "PlayScene.step(controls)" --> scene
  step --> tend["tendRange<br/>mana topped up, targets come back"]
  scene -- "events" --> log["What happened<br/>the last twelve events"]
  scene -- "drawn between the panels" --> canvas["game canvas"]
```

- The left panel lists every spell there is (`everySpell`: each combination of runes in each shape) under its shape's heading, with its runes; a click presses the shape, those runes and cast, one a step, exactly as the keys would. A new spell row or shape is listed with no change here. Under the switches, the right panel names the picked spell's parts: its runes, shape and effect tags, and the sounds its cast is heard as (`spellSounds`).
- The mage starts facing a dummy (monster rows from `data/monsters.ts`, standing still). A villager at half health stands by for heals. With the switches on, mana is topped up every step, a dummy that dies is back after 90 steps, and a healed villager is hurt again.
- Slow motion (down to a tenth), pause and single steps slow the whole game, sounds included. In slow motion the keys are still read 60 times a second and merged, so a quick tap is not lost between two game steps.
- While it draws, the lab narrows the screen (`view.w`) to the space between the panels, so the camera and HUD centre there.

## Playtest menus, snapshots and moments

Dev build only. Tools so that trying a change does not start with a new game: snapshots, prepared moments a preview page opens in; moments, the playtester's own game kept under a name; and two menus. Jump to, on the title screen and in the Cheats menu, starts play from a kept moment, a snapshot or a point of the first week, and Cheats in the pause menu changes the game being played. The menus live in `src/dev/devMenus.ts` (`JumpOverlay`, `CheatsOverlay`, and `Grid`, a menu of buttons in two columns). They work by key and by tap, so they work on a phone too.

```mermaid
flowchart LR
  subgraph making ["Making the points and snapshots (dev/jumps.ts, dev/snapshots.ts, pure)"]
    newgame["newGame(1)"] --> week["playWeek with the Bot<br/>the real rules, step by step"]
    week -- "watch: each step's events" --> keep["keep saveText(world) at each point:<br/>arrived, day-2 to day-8,<br/>day-N-evening"]
    keep -- "a recipe's from" --> recipe["RECIPES: play(world, script)<br/>makeSnapshots(jumps)"]
  end
  build["vite build, dev build<br/>vite.config.ts packed()"] -- "makeJumps(), makeSnapshots()" --> making
  making -- "packed in as __JUMPS__, __SNAPSHOTS__" --> jumpmenu
  env["PREVIEW_SNAPSHOT=id<br/>a PR's preview build"] -- "checked against the recipes,<br/>packed in as __OPEN_IN__" --> opening
  server["npm run dev<br/>nothing packed"] -. "the page makes them<br/>when first needed" .-> making
  link["the page's link<br/>#snapshot-id"] --> opening["openingWorld(location.hash)<br/>main.ts boot, dev build"]
  opening -- "a snapshot named" --> look["new PlayScene(world, keep: false)<br/>never saves"]
  opening -- "none, or not a snapshot" --> titlebtn
  boot["main.ts boot, DEV_TOOLS<br/>installDevMenus()"] --> seam["scenes/devSeam.ts<br/>jump, cheats"]
  seam --> titlebtn["TitleScene: Jump to"] --> jumpmenu["JumpOverlay<br/>kept moments, snapshots, the week"]
  jumpmenu -- "from the title" --> play["new PlayScene(world)<br/>saves into the one slot"]
  seam --> pausebtn["PauseOverlay: Cheats"] --> cheats["CheatsOverlay<br/>the CHEATS table"]
  cheats -- "Jump to..." --> jumpmenu
  jumpmenu -- "from Cheats" --> look
  cheats -- "Keep this moment" --> stored["local storage<br/>spellhaven.moments"]
  stored --> jumpmenu
  cheats -- "Copy this moment" --> box["momentBox<br/>the moment's code"]
  box -- "Paste a moment, Load" --> stored
  box -- "Paste a moment, Load" --> look
  cheats -- "edits the World directly" --> world["the play scene's World"]
  cheats -- "Speed" --> speed["dev.speed<br/>main.ts steps 1, 2, 4 or 8 times"]
  cheats -- "Frame timer" --> timing["dev.timing<br/>main.ts shows fps and frame time,<br/>and what went on in the longest wait"]
  cheats -- "Auto dash" --> dash["devSeam.autoDash<br/>controls.ts asks for a dodge every step"]
  cheats -- "Stage size" --> rows["dev.stageRows<br/>main.ts sizes the #hd canvas again"]
  cheats -- "Sleep until morning" --> sleep["PlayScene.sleepSoon()<br/>the night's rules run"]
```

**The seam.** `src/scenes/devSeam.ts` is an object with two optional builders, `jump` and `cheats`, and the Cheats menu's `autoDash` switch. `installDevMenus()` fills it in at boot, behind the `DEV_TOOLS` flag in `main.ts`. The title screen shows Jump to, and the pause menu Cheats, only when it is filled, so the player build has neither button and packs none of the dev code.

**Jump to.** `makeJumps()` in `src/dev/jumps.ts` has the week bot (`src/dev/bot.ts`, `playWeek` in `src/dev/week.ts`, see [Verification tools](#verification-tools)) play the first week from New game through the real rules, and keeps the World as save text at each point it passes, through `playWeek`'s `watch` option:

| Point | When |
| --- | --- |
| `arrived` | Day 1, once the arrival is done (the story's beat is `tower`) |
| `day-2` to `day-8` | Each `day-started`: the morning, at home |
| `day-N-evening` | 6 PM of a defense day (day 7 in the first week), with the day's preparing done and the night still to come |


A point whose day has a defense night (`isDefenseDay`) carries `night: true`. The menu draws its button with red words, "(raid)" after its name and a moon at each end, so the days that matter most for a playtest stand out.
None of the points is a stored file, so they cannot go stale: each is a state the current rules produce. `vite build` runs `makeJumps()` for the dev build and packs the result in as the define `__JUMPS__` (see [Build and publish](#build-and-publish)). The dev server leaves it undefined, and the page plays the week itself the first time the menu opens, which takes about 2 seconds while the menu says so. `jumpWorld(jump)` turns a point back into a World with `loadSave`, a fresh one each call.

The menu lists the page's kept moments first, newest first, then the snapshots, then the week's points. It shows 19 buttons a page; past that its last button is "More", which turns the page and says which page it is on. When the menu holds more rows than fit at 30 pixels each, the `Grid`'s rows shrink to fit the screen. Opened from the title screen, a jumped game is played like any other and saves into the one save slot; when a save exists, the menu's foot says the jump takes its place. Opened from the Cheats menu ("Jump to..."), the game jumped into takes the place of the one on screen as a `PlayScene` made with `keep: false`, so it never saves. A kept moment this build can no longer read does nothing when chosen.

**Snapshots.** A snapshot is a prepared moment a preview page can open in, so that looking at a change does not start with a new game. It is not a stored file but a recipe in `RECIPES` (`src/dev/snapshots.ts`): an `id` (lower case words joined by dashes, used in a link and a build), a `label` for the menu, `from`, the jump point it starts from, and `script`, lines of the dev script (`src/dev/script.ts`, see [Verification tools](#verification-tools)) run on that point's World. `makeSnapshot(recipe, jumps)` plays one recipe and keeps the World as save text, and throws, naming the recipe, if its point is missing or a script line fails; `makeSnapshots(jumps)` plays them all in order. Every build plays the recipes through the rules being built, so a snapshot is always a state those rules accept. `snapshotWorld(snapshot)` turns one back into a World with `loadSave`, a fresh one each call.

| Snapshot | Starts from | What its script does |
| --- | --- | --- |
| `town-morning` | `day-2` | `area town`: the square on a free morning |
| `forest` | `day-3` | `area forest` |
| `beach` | `day-3` | `area beach`, at the morning's low tide |
| `mine` | `day-5` | `area mine`: a fresh floor 1 |
| `mine-deep` | `day-5` | `floor 6`: a fresh floor 6, at its ladder |
| `raid-eve` | `day-7-evening` | `area town`: 6 PM before the night |
| `raid-night` | `day-7-evening` | `area town; clock 20:58`: the bell rings within half a minute |
| `tower-rich` | `day-8` | `gold 500; give wood 20; give stone 20`: at home with gold and materials to spend |

A page opens in a snapshot in one of two ways. Its link names one, `#snapshot-<id>` (as `index.html#snapshot-mine-deep`; a claude.ai page is handed only a plain name of letters, digits and dashes after the `#`, so that is the form, and `#snapshot-<id>` reads the same elsewhere), which `snapshotInLink(hash)` reads. Or its build names one: `PREVIEW_SNAPSHOT=<id> npm run build` packs the id in as `__OPEN_IN__`, and a name that is not a recipe fails the build, listing the ones there are. The link wins over the build. At boot, `openingWorld(location.hash)` in `devMenus.ts` gives that snapshot's World, and `main.ts` starts a `PlayScene` with it and `keep: false` in place of the title screen, so a preview page never saves over a game. A link that opens the asset lab (`#lab`) keeps the lab on screen: the snapshot is opened only while the title screen is still the scene. A link that names no snapshot this build has gets the title screen. The player build packs no snapshots and opens on the title screen whatever its link says.

A PR adds a recipe when its change shows best somewhere none of them reaches: a row in `RECIPES`, starting from the nearest jump point, with script lines that put the mage where the change shows. It builds its preview page with `PREVIEW_SNAPSHOT=<id> npm run build` and says in the PR description which snapshot the page opens in. `tests/snapshots.ts` plays every recipe.

**Moments.** A moment is the game being played, frozen by the playtester under a name, so it can be tried again and again, moved to another page, or handed to whoever is fixing a bug. Unlike a snapshot it is stored: save text read back through `loadSave`, which brings an older one up to the current rules or refuses it. `src/dev/moments.ts` is the pure part. `momentOf(world)` names a moment by its day, hour and area (`Day 3 2:10 PM forest`). A page keeps its moments in local storage under `spellhaven.moments`, newest first and at most `MOMENTS_KEPT` (6): `withMoment` adds one at the head and drops the oldest, and `momentsFrom` reads the stored text, giving an empty list for anything that is not one. A moment travels as a code, one line of text: `momentCode` writes the mark `SPELLHAVEN-MOMENT-1:` and then the moment's name and save as gzipped JSON in base64, and `momentFromCode` reads it back, ignoring spaces and line breaks a chat or a mail adds, and gives null for text that is not a code, a damaged code, or a save `loadSave` cannot read.

The code is copied from and pasted into `momentBox` (`src/dev/momentBox.ts`), a plain page text box over the game with Copy or Load and Close buttons, not a drawn menu: a phone's own copy and paste work in it wherever the page is shown, which the clipboard does not always do for a page inside another app. Copy uses the clipboard where the page may, and otherwise leaves the text selected for the phone's own Copy. The game hears no key or tap while the box is open.

**Cheats.** `CHEATS` is a table of buttons, in the menu's order, each a label and what it does:

| Cheat | What it does |
| --- | --- |
| Jump to... | Opens the Jump to menu over the game; what is chosen there takes this game's place as a game that never saves |
| Keep this moment (N kept) | Keeps this game as a moment on the page (`momentOf`), where the Jump to menu lists it |
| Copy this moment | Shows this game's moment code in the moment box, to paste into another page's dev build or send to whoever is fixing a bug |
| Paste a moment | Opens an empty moment box; Load keeps the pasted moment and starts it as a game that never saves, or says the text is not a moment this build can read |
| Forget kept moments | Clears the page's kept moments |
| Gold +100 | Adds 100 gold |
| 5 of every item | Five of every item but the staff into the bag |
| Unlock runes, bench, defenses | Every rune's unlock, brewing and the defenses |
| Full health and mana | Fills both bars |
| Monsters: calm / awake | Switches `world.monsters.calm` |
| Speed: 1x / 2x / 4x / 8x | Steps `dev.speed` round those four (see [Loop and screen](#loop-and-screen)) |
| Frame timer: off / on | Switches `dev.timing` (`src/dev/hook.ts`): `main.ts` then times each frame it draws and shows, top centre, the frames a second, the average and worst script time of a frame, the longest gap between two drawn frames with the script time of the frame that ended it, and the most steps one frame took, all over the last second (see [Verification tools](#verification-tools)). A second line, `in gap: stall N  touches N late N  resize N  calls N  hands N  after N`, says what went on during that longest wait: `stall` is the longest a 4 ms timer came late (the page itself was held up), `touches` the pointer downs, ups and cancels and `late` the most a pointer event came late (now less its `timeStamp`), `resize` the window's resizes, and `calls` the frames the screen asked for in that wait, `hands` the milliseconds the game's own pointer and touch handlers took, and `after` the longest the browser kept the page once a frame's drawing was handed over (how late a message posted at the end of the frame arrived). The line ends with `stage N draws N tris N tex N KB sent`: the draw calls and triangles of the stage's last frame and the textures it holds, Three.js's own count, and the KB of pictures sent to the graphics card a frame over the last second (`Diorama.info`). A long wait with no stall is the screen not asking for frames; with one, the page was busy |
| Auto dash: off / on | Switches `devSeam.autoDash` (`src/scenes/devSeam.ts`): `readControls` in `controls.ts` then asks for a dodge on every step, with no key or tap, so the mage dodges whenever he can. For telling a slow dash from slow taps on a phone |
| Stage size: full / 2x / 1x | Steps `dev.stageRows` (`src/dev/hook.ts`) round 1600, 768 and 384: the most rows of pixels the HD stage's canvas is drawn at (384 is one for each game pixel). `main.ts` sizes the canvas again when it changes (see [Speed](#speed)). For trying a lighter stage on a phone |
| Clock +1 hour | Moves the clock an hour on, no further than a minute before the day ends |
| Skip to 6 PM | Moves the clock to the evening, if it is earlier |
| Sleep until morning | Stands the mage at his bed in the tower and has the play scene press sleep (`PlayScene.sleepSoon()`), so the night's rules run as they would for a player |
| Go to: each area | One button per area: the mage goes to where the area starts him, and the shots in flight are dropped |

A cheat edits the World directly, as the dev script's edits do; it is a tool, not a rule. The ones that move the mage (sleep, Go to) shut every menu, so the game goes on at once; the rest leave the menu open and their labels show the new state. `tests/jumps.ts` runs every cheat and checks that the World still steps and saves; `tests/snapshots.ts` checks the snapshots and the pure part of moments.

## Build and publish

| Command | Output |
| --- | --- |
| `npm run dev` | Vite dev server with live reload. Also the only way of running the game in which the asset lab can save tweaks to disk (`scripts/labSave.ts`, a Vite plugin that exists only in the dev server) |
| `npm run build` | Type-check, then `dist/`: `index.html` with the code and every picture, sound and font as files beside it under `assets/`, dev tools on (with the Jump to menu's points, made by playing the first week while building, and the snapshots made from them) |
| `PREVIEW_SNAPSHOT=<id> npm run build` | The same dev build, which opens in the snapshot `<id>` instead of the title screen, for a PR's preview page; a name that is not a snapshot fails the build (see [Playtest menus](#playtest-menus-snapshots-and-moments)) |
| `npm run build:prod` | The same into `dist-prod/`, dev tools off (`--mode prod`) |
| `npm run build:onefile` | Type-check, then `dist-onefile/index.html`: the player build in one self-contained file, every asset packed in as a data URL (`--mode onefile`), for playing straight from a downloaded file; the release's web page |
| `npm run build:native` | Type-check, then `dist-native/`: the player build (dev tools off) for the Windows and Android apps, as `index.html` with its asset files beside it (`--mode native`) |
| `npm run build:native:dev` | The same into `dist-native/` with the dev tools on (`--mode native-dev`), for trying the dev build as an app on a phone |
| `npm run desktop` | `build:native`, then the Windows app's window (`electron .`) on this machine |
| `npm run dist:win` | `build:native`, then the Windows portable `.exe` into `release/` (electron-builder; works on Linux, nothing is signed) |
| `npm run android:sync` | `build:native`, then copy it into the Android project (`cap sync android`). `cd android && ./gradlew assembleDebug` then builds the APK, which needs the Android SDK |
| `npm run perf` | Frame time, canvas calls, allocations and load time of `dist/index.html` (served over http with its files) in headless Chromium, on a desktop and a phone profile (see [Verification tools](#verification-tools)). Needs `npm run build` first |
| `npm run models` | Write the HD stage's models into glTF files in `assets/models/` from their source, `art-src/models/models.ts`, with a box for every `box` sprite the areas place, and delete files left from a sprite that no longer has a model (`scripts/models.ts`). Run it after changing a model, a box entry in `shapes.json` or a box sprite's size or foot point; `tests/models.ts` fails until then |
| `npm run build:editor` | Type-check, then `dist-editor/index.html`: the script editor page with its previews of the game in one file, to publish to the editor's artifact page (`vite.editor.config.ts`) |
| `npm run tiles` | Rebuild `assets/tiles/` and `assets/decals/` from `art-src/` (Python with Pillow) |
| `npm run title` | Rebuild `assets/ui/title/`: the logo, trimmed from the PixelLab image in `art-src/title/`, its shine, and the sparkle sheets (Python with Pillow) |
| `npm run hitfx` | Redraw the warning rings (small, mid, large and the boss's) and the glob's shadow in `assets/fx/` and their entries in `effects.json` (Python with Pillow) |
| `npm run touchart` | Redraw the big touch button's green use face, the clear-runes touch button and its key hint (`scripts/touchart.py`, Python with Pillow) |
| `npm run lockart` | Redraw the aim lock's ring (`assets/fx/lock-on.png` and its entry in `effects.json`), its touch buttons and its key hint (Python with Pillow) |
| `npm run signs` | Redraw the building signs `assets/props/sign-<name>.png` from `art-src/signs/blank.png` and the icons in `scripts/signs.py` (Python with Pillow) |
| `npm run buildings` | Rebuild the buildings, the stall, the request board, the well, the barrel, the hay bale, the lamp post, the signpost, Wick's lantern (dark and lit), the hearth (lit and cold) and the forge (banked and hot) in `assets/props/` from the PixelLab map objects in `art-src/buildings/`, and print each sprite's size and wall centre and half width for the area files (`scripts/buildings.py`, Python with Pillow) |
| `npm run carry` | Rebuild the mage's carry sprites (`carry-idle.png`, `carry-walk.png`) and levitate sprites (`levitate-idle.png`, `levitate-walk.png`) from `art-src/mage/` (`scripts/carry.py`, Python with Pillow) |
| `npm run menubuttons` | Rebuild the small round menu buttons of the keyboard HUD (`menu_*` in the UI kit) from the touch buttons of the same name (`scripts/menubuttons.py`, Python with Pillow) |
| `npm run storyart` | Redraw the story's marker and edge arrow in `assets/ui/story/` (`scripts/storyart.py`, Python with Pillow) |
| `npm run markart` | Rebuild the two "!" marks from the PixelLab stills in `art-src/marks/`: the monster's notice sheet `assets/fx/notice-mark.png` with its entry in `effects.json`, and the request note `marker_request` in the UI kit with its size in `kit.json` (`scripts/markart.py`, Python with Pillow) |
| `npm run uiart` | Redraw the UI kit's frames (windows, insets, buttons, item slots) and their `kit.json` entries, and cut `assets/ui/fonts/PixelifySans-SemiBold.ttf` and `-Medium.ttf` from the variable font in `art-src/fonts/` (`scripts/uiart.py`, Python with Pillow and fontTools) |
| `npm run beachart` | Rebuild the beach's props in `assets/props/` and its gathering spots and their picked looks in `assets/plants/` from `art-src/beach/`, draw the seashell's icon into the UI kit, cut the Shell Crab's strips into `assets/monsters/shell-crab/` (and its still picture, `assets/monsters/shell-crab.png`) and draw the `open-stars` sheet into `assets/fx/` with its entry in `effects.json` (`scripts/beachart.py`, Python with Pillow) |
| `npm run mineart` | Rebuild the mine's rocks and their cracked looks, the hole, the ladder, the lift and the mine's mouth, the Rubble Mite's and the Drip Slime's strips, and the Stone and Crystal icons from the PixelLab images in `art-src/mine/` (`scripts/mineart.py`, Python with Pillow) |
| `npm run raidart` | Cut the raid monsters' strips and stills (the Dusk Moth, the Bark Ram and the Balm Toad in 56 pixel cells, the Briar Mother and the Slag Golem in 112 pixel cells, with a wind-up and an attack strip for each of their moves) into `assets/monsters/` from the PixelLab pictures and animation rows in `art-src/raid/`, and draw the raid's marks into the UI kit: `mark_weak`, `mark_resist`, the four gate arrows, `icon_boss` and the four element pips (`scripts/raidart.py`, Python with Pillow) |
| `npm run clink` | Rebuild the Shell Crab's two sounds: `assets/audio/sfx/shell-block.mp3`, the knock of a hit on its shell, from a click of noise and four ringing partials, and `crab-snap.mp3`, its pincers snapping shut as it strikes, from two banded clicks with a knock under each; nothing is recorded (`scripts/clink.py`, Python with numpy, and ffmpeg) |
| `npm run attacksfx` | Rebuild the forest monsters' attack sounds, `imp-lunge.mp3`, `capling-spit.mp3` and `shade-slam.mp3` in `assets/audio/sfx/`, from noise and sine tones; nothing is recorded (`scripts/attacksfx.py`, Python with numpy, and ffmpeg) |
| `npm run irissfx` | Rebuild `assets/audio/sfx/iris-close.mp3`, the soft falling whoop of the circle closing on the mage as he walks out of an area, from a sine sliding down from about 520 Hz to 170 Hz with a quiet octave above it, a breath of noise and a small low bump at the end; nothing is recorded (`scripts/irissfx.py`, Python with numpy, and ffmpeg) |
| `npm run gardenart` | Redraw the garden plots' soil sheets (`assets/props/plot-soil.png`, `plot-soil-wet.png`) and the two seed icons in the UI kit, and copy the sown mounds (`assets/plants/herb-sown.png`, `shroom-sown.png`), the young redcaps and the turnips from `art-src/garden/` (`scripts/gardenart.py`, Python with Pillow) |
| `npm run treeart` | Rebuild each tree's cut stills, shake and fall sheets, stump and layout file in `assets/props/trees/` from the PixelLab animations in `art-src/trees/`, and draw the Wood icon in the UI kit (`scripts/treeart.py`, Python with Pillow) |
| `npm run defenseart` | Rebuild the defenses' sprites in `assets/defenses/` and their icons in the UI kit, from `art-src/defenses/` and `scripts/defenseart.py` (Python with Pillow) |
| `npm run upgradeart` | Rebuild the tower upgrades' sprites (`assets/props/upgrade-*.png`) and the order book (`assets/props/orders.png`) from `art-src/upgrades/`, with the spire's crystal, the rug's lit runes and the runes round the door made by `scripts/upgradeart.py` (Python with Pillow) |
| `npm run appicon` | Remake `build/icon.png` (the Windows icon), the Android launcher icons and the Android splash pictures from `assets/ui/title/logo.png` (`scripts/appicon.py`, Python with Pillow) |
| `npm run audio -- <folder>` | Rebuild `assets/audio/` from a folder of generated source audio: trims and levels the sound effects, finds each track's loop and writes the loop points into `music.json`, and makes each ambience loop and gives it a row in `ambience.json` (Python with numpy, and ffmpeg) |
| `npm run script:check` | Say what is wrong with `script/script.json`, if anything, and exit with an error if so |
| `npm run script:list` | Every entry of the script: who says it, when, how much room it has, and its lines |
| `npm run script:status -- <listing>` | Which entries were edited on the script editor page and are not in the game yet, given a listing of the page's `script` collection |
| `npm run script:pull -- <listing>` | Take the page's edits into `script/script.json`, and say which were left on the page and why |
| `npm run script:push -- [listing]` | Write the documents that bring the page up to the file into `.scriptsync/` (with no listing, the documents for an empty page) |
| `npm run editor:shots` | Take the script editor's backdrops, `script/editor/backdrop-town.png` and `backdrop-tower.png`, from the dev build (`scripts/editorshots.ts`; needs `npm run build` first) |
| `npm run week` | Play the first week with the bot and print its report (`scripts/week.ts`; `-- --seed n`, `-- --hands n`, `-- --lazy`, `-- --log`; see [Verification tools](#verification-tools)) |

Every build but the one-file one is `index.html`, one script file (the code, with the script, the JSON tables and the model files in it) and every PNG, MP3 and font as its own file under `assets/`, loaded by relative path (`base: './'`). So a browser downloads them side by side, keeps them between visits, and fetches a music track only when it first plays. Each file's name carries a hash of what it holds, so a new build renames only the files that changed. Two kinds go into the code as data URLs instead: the model files (`.glb`, about 0.3 MB in all), because a claude.ai page cannot serve a `.glb` file beside it, and every picture under 4 KB (`SMALL_PNG`, about 240 of them, 0.3 MB), because a claude.ai page holds at most 512 files and the build would otherwise pass that. The dev build (`dist/`, about 7 MB in all) and the prod build (`dist-prod/`) are what the two canonical pages are published from, with all their files; the native build (`dist-native/`) is the same files for the apps, loaded from disk. The one-file build (`dist-onefile/`, about 9 MB) packs everything into `index.html` with `vite-plugin-singlefile`, for the release's web page, which must play when opened straight from a downloaded file.

Every build squeezes the PNGs it ships (`scripts/squeezePng.ts`): oxipng, through `@napi-rs/image`, recompresses each one without changing a pixel and leaves out its metadata, which takes the game's pictures from about 1.9 MB to 0.6 MB in a few seconds. The files under `assets/` stay as they were made (a PixelLab picture keeps its content credentials there), and a new picture needs nothing done to it. It squeezes each PNG file of the bundle and each PNG data URL in the code (the small pictures, or every picture in the one-file build).

`vite.config.ts` sets `__DEV_TOOLS__`, which `src/flags.ts` exposes as `DEV_TOOLS`; the prod, native and one-file builds drop the dev code. On `vite build` its `packed()` also sets three defines for the playtest menus. For the dev build, `__JUMPS__` holds the Jump to menu's points as save text, from `makeJumps()` (`src/dev/jumps.ts`), which plays the first week with the bot while building; `__SNAPSHOTS__` holds the snapshots, from `makeSnapshots()` (`src/dev/snapshots.ts`), which plays each recipe on its point; and `__OPEN_IN__` holds the snapshot the page opens in, named by the `PREVIEW_SNAPSHOT` environment variable, or null. A `PREVIEW_SNAPSHOT` that is not a recipe's id stops the build with an error that lists the ids. For the player builds all three are null. The dev server sets none of them, and the page makes the points and snapshots itself when the menu first opens or a link names a snapshot (see [Playtest menus](#playtest-menus-snapshots-and-moments)). After the dev and prod builds, `scripts/artifact.mjs` also writes `artifact.html` beside the page: the canvas, styles and scripts without the outer page.

A browser will not let a page opened straight from disk (`file://`) fetch the files beside it, so `npm run drive`, `npm run perf` and the browser tests open a build through `scripts/serve.ts`, a small http server on this machine that serves the page's folder.

The script editor's build, `vite.editor.config.ts`, starts from `script/editor/index.html` instead of the game. It packs the page, `src/dev/scriptPreview.ts` with the game's screens it draws, the UI kit, the fonts, the story marker, the villagers' idle frames, the grass strip the page lies on and the two backdrops into `dist-editor/index.html` (about 1.1 MB), with dev tools off. `dist-editor/` is not committed. That file is what Claude publishes, as `index.html`, to the script editor's artifact page; [SCRIPT.md](SCRIPT.md) has the steps.

## Releases and the apps

The game ships three ways, as in Spell VS Steel: a Windows `.exe` (Electron), an Android APK (Capacitor) and the one-file web page (`build:onefile`). Both apps wrap the native build, `dist-native/`, and run the same code as the browser. The Release workflow (`.github/workflows/release.yml`) builds all three and attaches them to a GitHub Release.

```mermaid
flowchart LR
  subgraph builds ["The builds (vite.config.ts)"]
    dev["dev: dist/<br/>index.html, asset files beside it, dev tools on"]
    prod["prod: dist-prod/<br/>the same, dev tools off"]
    native["native: dist-native/<br/>the same, for the apps"]
    onefile["onefile: dist-onefile/<br/>one index.html, assets packed in"]
  end
  dev --> tests["npm run test:e2e, npm run drive"]
  dev --> devpage["dev build page"]
  prod --> page["main build page"]
  onefile --> webhtml["Spellhaven-version-web.html"]
  native --> electron["electron/main.cjs<br/>electron-builder"]
  native --> cap["cap sync android<br/>gradlew assembleDebug"]
  trigger["tag v* pushed,<br/>or run by hand with a version"] --> wf["Release workflow"]
  wf --> win["windows job<br/>npm test, build:native, .exe,<br/>build:onefile as the web page"]
  wf --> and["android job<br/>build:native, cap sync, APK"]
  win --> rel["release job<br/>gh release create v-version"]
  and --> rel
  electron -.-> win
  cap -.-> and
  onefile -.-> win
  rel --> gh["GitHub Release<br/>Spellhaven-version-win.exe (portable)<br/>Spellhaven-version-android.apk<br/>Spellhaven-version-web.html"]
```

| Part | What it is |
| --- | --- |
| `electron/main.cjs` | The Windows app's shell: one window (1280 by 768, black behind the game) that loads `dist-native/index.html`. No menu bar, no preload, no quit button of its own. F11 or Alt+Enter toggles fullscreen. A link opens in the real browser instead of in the window. electron-builder's settings are the `build` key in `package.json`: a portable `.exe` named `Spellhaven-<version>-win.exe`, with `build/icon.png` as its icon |
| `capacitor.config.json`, `android/` | The Android app: a Capacitor project, app id `com.wesleyt4n.spellhaven`, held in landscape, fullscreen, with a black splash showing the logo. `cap sync android` copies `dist-native/` into it. It has no Capacitor plugins. The phone's Back button is not handled yet: it is not wired to the game's pause |
| `scripts/appicon.py` | Cuts the tower and its hat out of `assets/ui/title/logo.png` onto a night-blue square for `build/icon.png` and the launcher icons under `android/app/src/main/res/mipmap-*`, and puts the whole logo on black for the splash pictures under `res/drawable*/splash.png`. The game itself never loads these |

Saves are the game's usual `localStorage` (see [Saves](#saves)), kept by each app: on Windows in Electron's storage for the app, under the user's app data folder, so a newer `.exe` finds them; on Android in the app's WebView.

**Cutting a release.** Run Actions > Release > Run workflow with a version such as `0.2.0`, or push a tag: `git tag v0.2.0 && git push origin v0.2.0`. The version sets the file names and the version inside both apps. The workflow has three jobs:

- `windows` runs `npm test`, `build:native` and electron-builder for the portable `.exe`, then `build:onefile`, copied as `Spellhaven-<version>-web.html`.
- `android` runs `build:native`, `cap sync android` and `./gradlew assembleDebug`, and names the APK `Spellhaven-<version>-android.apk`. Its version code is the workflow's run number. A run by hand with no version may tick `dev_tools`: the job then runs `build:native:dev`, so the APK has the Cheats menu and the frame timer. A release is always the player build.
- `release` runs `gh release create v<version>` on the commit that was built, with the three files and notes generated from the pull requests merged since the last release.

Run by hand with the version left blank, or on a pull request that changes the apps' files (the `paths` list in the workflow: the workflow itself, `electron/`, `android/`, `build/`, `capacitor.config.json`, `vite.config.ts`, `package.json`, `package-lock.json`), it only builds, and keeps the files as workflow artifacts for 30 days. No Release is made.

**Signing.** Nothing is store-signed. The `.exe` is unsigned, so Windows SmartScreen asks for "More info > Run anyway". Android asks to allow installs from the browser or file manager. The APK is signed with a play-test key from the repository secrets `ANDROID_KEYSTORE_B64` (the keystore in base64) and `ANDROID_KEYSTORE_PASSWORD` (key alias `playtest`) when they are set; without them it gets a throwaway debug key, and a newer APK will not install over an older one. Both secrets are set, and the workflow prints the signing certificate of each APK it builds in the job's summary.

**What has been checked.** The Electron window was opened on Linux: the game booted with no errors and read a sound file. The `.exe` has been packaged on Linux but not yet run on Windows. The APK is built by the workflow but has not yet been run on a phone.

## Testing and CI

`npm test` runs `tests/run.ts`, which finds every `tests/*.ts` but itself and the three browser tests and runs each in its own tsx process, one per core at a time. `tests/properties.ts` takes far longer than any other file, so it runs as one part per core (each process checks every Nth property, set by `PROPS_PART`), and the property parts and `tests/furniture.ts` start first. Each is a plain script of assertions over `src/game/`, so it passes when its process ends cleanly; a new file in `tests/` is picked up without being listed anywhere. Every test runs even after one fails, each test's output is printed in name order, and the failed ones are listed together at the end with the command to re-run them. `npm test -- mage defense` runs only the named tests.

| Test | Checks |
| --- | --- |
| `tests/area.ts` | For every area: each tile has pictures the art holds, only sand, dirt, cobble and water are laid over another terrain, a ground detail lies inside a plain tile, cream paving stones stay on plain cobble, the start, spawns and exits are standable, solid props block, every exit has a way back, and from the start a walker can reach every exit, arrival, spawn, usable prop and point of a villager's route. Actors block each other and the dead do not, sliding, exit strips. How a tile's layers follow from its corners, that a winding road is in one piece and a patch covers its block. Each building is at least five tiles wide, blocks its walls and leaves its door spot free; the inn, smithy, store and tower each have the standard sign in front and homes have none; the tower is on the hill and not in the town, its door can be used, and the lane leads there and back |
| `tests/mage.ts` | Easing up to walk speed, sliding to a stop, eased turns, the same top speed on a diagonal, facing, the eased slow walk and locked facing through a cast and its two events, a cast dropping a run to the shuffle, sliding along the well, a villager in the way. The dodge step: its event, distance, locked direction, rest time, invulnerable window, a dodge interrupting a cast and its spell never going off, a resting dodge not interrupting, a cast pressed mid-dodge starting as it ends, stopping flush at a wall, and nothing at zero HP |
| `tests/particles.ts` | Every spell, the named ones and every combination built in another shape, has a particle recipe of its own (a shot with a trail and a hit), a named spell keeps its own and a built one is made once, every colour ramp an emitter cuts holds a colour (the world's recipes too), each spell's particles stay finite, play the same from the same seed and all end, and the rune circle rides the mage and goes when his cast stops. Every world burst plays at its spot, shows something and ends within 6 seconds; every steady effect, held for 3 seconds while its spot moves, keeps one play whose riders move with it, ends within a few seconds of being let go and starts again when held again |
| `tests/spells.ts` | The spell grammar (the 14 named spells exactly as before it, every combination in every shape sound and found by its id, wider shapes softer and dearer, a built spell cast and landing; an earth wall rising across the aim, landing on the imp on its line, standing pillars nobody can stand in and no defense, coming down after `WALL_STEPS`, also in another area), every effect sheet's layout adds up (the 14 named spells are compared leaving out `react` and `bite`), one-shot effects end, fireball range and early burst, a fireball hurting and killing a monster and not a villager, sprinkle and heal targets, the pipeline's team rules |
| `tests/runes.ts` | That the toasts stay one short line and the grimoire fits the screen. Combinations in either order, the same rune twice casting a dearer and stronger spell of the same kind with effect sheets of its own, repeating a cast, starting over, shape keys (a combination cast in another shape at that shape's cost, a shape before or after the runes, a second shape replacing the first, the named spell's own shape giving the named spell, a shape or rune after a cast starting afresh, a shape pressed with cast in one step reshaping the runes loaded even after a cast (and a shape not learned leaving them), a full combination keeping its shape, clearing), what each kind of fizzle costs, mana spent, discovery and its XP paid once, hints, all four runes known from the start, a rune added later locked and unlocked at its XP total, one rune slot in a new game (a second press starting over, the four plain spells castable), XP alone opening no slot and learning Twin runes opening the second, both slots in a plain world, every spell castable from its runes, a push moving a monster and not a villager and stopping at the well, and mana coming back a point every `MANA_REGEN_STEPS`, never past a full bar, not during a cast and not while he is knocked out |
| `tests/states.ts` | Lasting states: every cell of the reaction table on a monster, Baked holding against every element, the same element twice lengthening up to the cap, the steam scald hurting those around but not starting a reaction, Burning's ticks and the kill they make, fanning a fire onto a flammable neighbour, Wet's longer push, Muddy and Baked walking (and a Baked monster's held pose), a Muddy mage walking at half speed, his own elements leaving nothing on him, villagers soaked and muddied but never burned or baked and remarking with how they feel (a liked state adding friendship once a day, a disliked one nothing), a Muddy villager walking home at half speed, each monster's own reaction (a Wet Shade taking double and `state-changed` naming its row, fire through a Wet crab's shell where a dry one blocks it, a burning imp lighting a capling beside it but not a crab or one further off while a burning capling spreads nothing, a Muddy Capling never winding up until the mud wears off), Sprinkle then Fireball on an imp in play, which named spells make no state, saves from version 17 (no states) and 18 (no props' table) loading, and props that catch fire: a prop that does not catch taking nothing, Wet hay, earth leaving it be, fire on it only steaming, hay catching and its fed fire not burning out, wind fanning it onto the bale beside it, douse, dry and smother, and a `react: false` fire leaving nothing. `tests/properties.ts` adds that water always ends Burning, nothing reacts with Baked and every state wears off, and that a state is held only by a living mage, monster or villager in his area, never past its cap, and on a villager only Wet or Muddy |
| `tests/mine.ts` | The mine: the rock and band tables hang together (real items and monsters, every floor in a band, a lift stop every fifth floor); every room piece is 9 by 9 with floor at its middle and an `o`; the passages join every room for 200 seeds; for nine floors and seeds the same seed gives the same floor, its edge is all rock, and with every rock standing the ladder, every monster, the far hole and every room's middle can be walked to from the start, with a spot beside every rock to cast from; the mountain is reached from the town's north path and the lift stands there once a stop is reached; walking from the town to the mountain, in at the mouth and back up the ladder; fire, water and wind leave a stone whole and three Sprouts chip and break it (each chip a hit pause, cracked look at half, its stone spilled and caught, the chips kept through a save), one Overgrowth breaks a stone and ore takes two; the hidden hole opens under its rock and leads one floor down; beating every monster opens the far hole; floor 5 is a lift stop and the lift goes there; `world.mine` survives a save |
| `tests/lessons.ts` | Learning shapes: a new game knows Bolt and Spray and a plain world all four; an unlearned shape key is refused and leaves the shape alone; Heal (a ring) fizzles for its shape at no cost until Ring is learned and casts as a spray; Old Fen teaches nothing to a stranger, teaches Ring once at `RING_LESSON_HEARTS`, and Heal is a ring again; the rune stone starts overgrown, teaches nothing then, shrugs off water, burns bare once under fire, then is named by interact (`stone`) and teaches Wall once; a save keeps the shapes and the bare stone, and a save from version 16 knows all four |
| `tests/skills.ts` | The skill table is a tree (one root, each skill one tier below the one it needs, one skill a tier on each branch, words that fit), the level sizes and the bar's fill, a new game at level 1 with no point and a plain world with Twin runes free, a reward's level-up event (once for several levels), learning refused for no point, an unknown skill, one learned and one whose earlier skill is not, what each skill changes (health, mana, cast time and cost on a real cast, the dodge's rest, a Power fireball hitting a quarter harder, crops, wood, request gold), a save keeping the skills and an older save's second slot becoming Twin runes, and the grimoire's Skills page asking with the `learn` act and changing nothing itself |
| `tests/monsters.ts` | Each monster notices, warns, strikes and can be dodged; its weak element hurts it twice as much and an element it resists half, and the hit says which (the crab's is tried while it is open); a water, earth or wind effect with a `bite` hurts a monster weak to its element by its bite doubled, its own damage counts where that is more, and one with no bite hurts nobody; every water, earth and wind effect of the named spells bites; tiers; the hit pause freezes everything and keeps a press; the gap between pauses; stagger and knockback; aggro when hit from afar; the finishing blow, slow motion and drops (spilled on the ground where it died, not paid into the bag); a villager's hit does not pause; the knockout and waking; the leash; `calm`; a shot or spray landing on a monster's body clear of its feet while walking still uses the feet; aim assist toward a foe inside the cone, the nearer of two, and never outside it, behind him or at his own side; the aim lock: what a press takes (the foe in front first, nobody out of reach, never his own side), facing the target while walking, casting and after a dodge, a locked fireball and a locked spray landing from angles no facing gives, letting go, losing a far target, moving on when the target dies, and a knockout dropping it. The forest stays wild: nothing comes back during the day, a beaten forest monster is back whole the next morning at its spawn, one never beaten is neither doubled nor healed, and the morning puts none in the town. A new world has no monster and no monster spawn in the town, its monsters' brains are all in the forest or on the beach, the raiders and bosses live nowhere, and only Shell Crabs live on the beach; a version 8 save loads without the three that lived at its edge while keeping a night's own. The Shell Crab: the only row with a shell; far off, a fireball bounces off it (`hit-blocked`, no hurt, no hit) and it notices the mage and targets him, then walks up and attacks; it can be hurt and shoved in `windup`, `strike`, `recover` and `stagger` and in `idle`, `notice` and `approach` is neither, while a slow still takes hold; no other monster is ever `shelled`; killed, it spills a seashell about three times in four. Every kind of press kept through a hit pause and played once (`rest` among them); `knockOut`, `settle`, `removeMonsters` and `dropFlights` |
| `tests/world.ts` | What a new world holds, interact, walking between two test areas (stepping onto the exit reports `area-leaving` and starts a crossing, the world stands still for `CROSS_STEPS` frozen steps whatever is pressed, a save made mid-crossing arrives just the same, and `area-changed` comes on the last step), a save round trip mid-cast, `grant`, the bag, the overlay stack, the dev script parser |
| `tests/forest.ts` | The forest is about as big as the town. In every area each exit, spawn point and usable prop can be walked to, and exits come in pairs. Walking the road to the forest and back, picking a herb and a redcap (the pieces land beside the spot and fly into the bag), a picked spot giving nothing until its day, the trip count, a save round trip with picked spots, the bag screen's stacks, moves and closing |
| `tests/drops.ts` | A spill of 7 makes four pieces of 1, 2, 2 and 2 that land and come to rest; pieces far from the mage never fly; near ones fly only once landed and settled, and caught they go into the bag and the trip; notes add up pieces of one item and stack another item above; a delayed spill is unseen and still until its time; a knocked-out mage pulls nothing; wood spilled into a trunk rests on free ground; pieces left behind wait in their area and survive a save; a save from version 13 loads with an empty `drops`; a new day sweeps them; a resting piece hovers within its range |
| `tests/beach.ts` | Walking the town's south road to the beach and back, and all the way down from the square; the way out lies below the story's arrival spot and the night's south gate; nobody lives on the beach, and a Shell Crab stands at each of its spawn points (all marked `returns`), on sand it can stand on, well away from where the mage walks in; sand is walked on and the sea is not; every tile of only sand and water is drawn from the shore sheet with the right cell, and there is a long shoreline; every shore tile and no other has a cell of the wave sheet, the same cell of a later atlas as time goes on, and the loop comes round; the town has no waves; no lily pads on the sea; the text map shows sand; shells, salt and driftwood each pay their own item, once caught, and count towards the trip; seashells are sold and never bought; a save made with the beach keeps its crabs, and one from before the beach (no slot for it and no crab's brain) loads with an empty slot for it |
| `tests/tide.ts` | The tide: the level curve (low at 6 AM, high at 7 PM, rising then falling); what high water covers (the net flat, the creek's neck and the flats shells, only sand, never the spawn points or the road) and low water nothing, more as it rises; an Earth pillar at the neck keeping the flat dry and a fire one holding nothing; `areaIn` the fixed beach at low water, the same `Area` for the same tide, the flats walkable at low water and not at high; flats shells reached in the morning and not in the evening; the mage moved out of the sea when the clock jumps; an Earth wall at the neck setting as a bank, outlasting `WALL_STEPS`, keeping the flat dry through high water and coming down after midnight, while a fire wall is never banked and falls as usual; the nets job never offered without the Wall shape, done when the tide turns with the nets dry (paid from the town too, the nets back to stage 0) and spoiled when the sea reaches them (the nets tangled) |
| `tests/time.ts` | The clock's speed and the length of a day, sleeping only at the bed, passing out at 1 AM mid-cast, the late wake and half mana, waking beside someone standing on the spot, the week and the defense nights every third day from day 4 (`nightNumber`, and only day 7's night closing the week), the clock text and the sky's colour (`skyColour`). Saves: a round trip mid-cast, text that is not a save, newer and unknown versions, a World from before saving began, missing slots filled, storage falling back to memory |
| `tests/villagers.ts` | Every route leg is clear of props and water and every line fits the talk box. Standing at work by day, walking home in the evening and back, turning round mid-leg, waiting for the mage, a new morning (everyone in place, never on top of the mage, the hurt rest), staying home while hurt and the heal spell ending it, which line is said when, the daily friendship, hearts, death |
| `tests/garden.ts` | The crop table hangs together (the store sells each seed, a picture for each day, each crop goes into a potion, no two crops share a picture). `soilJoins` picks the soil cell from a tile's neighbours. Plots only on open grass on the hill: none in the other areas, room for at least 40, not on the tower's doorstep or the path out, the path, the town or past the limit. On grass the interact key reaches nothing and water and fire make nothing; an earth spell makes the tile in front of him a plot, once. An empty plot with no seeds, sowing taking one seed, no second seed, a dry night growing nothing, watering once a day, a watered morning growing a day and the pictures following, stopping at ripe, earth on a watered crop growing it a day there and then (not on dry soil, once a day, again the next day, never past ripe), a save keeping the garden, harvesting onto the ground and into the pack and the plot staying a plot. The seed in hand sown first and the staff back in hand when it runs out. Overgrowth making several plots and Downpour watering them all. A version 9 save loads with an empty garden |
| `tests/timber.ts` | The tree table hangs together (a real item, sensible numbers), every tree prop names a real row and has a trunk, only the forest's can be cut, the forest is full of trees, the root barrier is built of wood. Decided numbers: Gust cuts 1, Gale cuts through a tree at once, every spell with wind in it cuts and nothing else does. For a lone oak and a lone pine: fire, water and earth leave it alone; two Gusts make two cuts, each with a solid hit's pause and the tree leaning away from the mage; the third fells it with a big hit's pause, its wood spilled on the far side where the crown lands (`FALL_STEPS` matching the clip's `CRASH_FRAME`, `FALL_SPILL` short of `CRASH_X`) and counted on the trip once caught; a stump takes no more cuts, gives nothing and still blocks; it survives a save and stands again whole after its days; Gale fells it at a stroke. Cut from the east, a tree leans west. The trees of the town and the hill are reached by the wind and stand |
| `tests/requests.ts` | The table: every villager, prop, item and spell a request names exists and every line fits its box. Each of the ten requests played through each of its solutions, the spell hint, the reward and the hearts, the prop stages, a spoiled request, running out, the villager dying, taking from the board and by talk, what a villager says when, the fallen tree blocking the road and going, and a save round trip. The lantern's hit box: wider than its post and blocking no walking, a fireball lighting it from eight spots off its row and column, and missing it when he faces away or it is outside the cone. The daily jobs: the table (unique ids, the three kinds from both sources, a day open, 8 to 15 gold, the XP and part of a heart, lines that fit, a real `waitsFor`, enough monsters to hunt and the props on the map), none in a plain world, and in a new game none on day 1 and then one board job and one asked job every morning from day 2, never yesterday's, never before the week request they wait for has ended or a wind chore before the wind rune, with yesterday's untaken ones gone without a `request-failed`; the trough filled with water and the washing dried with wind, paying gold, XP and a quarter of a heart; the chores made for lasting states: Tobin's hay opening with two bales alight that never burn out, wind fanning it onto the third and adding to the job, water and earth putting each out and the job done once none burns, hay he lights himself out by morning; Fen's brambles burned away by fire and wind running down the path, each heard and seen going, the job done, and a burned patch no longer stopping a shot; fire on Maren's washing spoiling the job and scorching it; a taken job running out and a save round trip; and the upgrade from version 9 giving daily jobs only to a guided game. Following a request in the quest tracker: only a taken one, choosing it again or the story goes back to the story, the choice is saved and goes when the request ends, and the upgrade from version 14, and the dev scripts' `stage` |
| `tests/quests.ts` | The quest tracker and the quest log without a screen: the story's goal is the quest in a new game and heads the log with its how-to (its own wording on a touch screen); a plain world follows the first request taken until another is chosen; a request on show that pays out stays a moment as done and one that runs out does not; a story goal moving on within the day is done (and heard) and one left at nightfall is not; a log longer than its list scrolls with the keys and the wheel, a finger slid up it scrolls it without picking a quest; the ways to do a request read from its goal as icons (or as "/", together as "+", a part asked n times once with its number, healing as water and earth, a hunt as the monster), and every request has one |
| `tests/tower.ts` | The recipe, repair and price tables hang together (every recipe needs something bought and something gathered, nothing sells back at a profit). The store: buying, selling, each refusal, shut at night, out of reach. The bench: refused while broken, the repair's cost, a brew taking its ingredients, one at a time, ready on the minute and said once, waiting over a night, running over midnight, surviving a save, taken with interact. Eating and drinking: refused when it would restore nothing, the item kept until he finishes, what each restores, the slow amble, a dodge breaking it off, no cast mid-bite, mana coming back by itself a point every `MANA_REGEN_STEPS` while he waits, and a mana potion giving at least what 20 seconds of waiting gives. Quick slots filling themselves, swapping, and saying so when empty. The tower's door both ways. The tower room's furniture: every piece there, standing on the square floor; every piece but the fireplace facing four ways, each facing its own picture of the size the prop states with its base point on it, blocking ground if the south view does (no wider than the picture), on the same spot, and turning back to the south view; the fireplace not turning; the fireplace in the middle of the back wall with its two windows mirrored either side, and the fire a looping sheet of its own. The windows' hours (`windowMix`: dawn at 6, day from 7:30 to 5, dusk at 7, night from 9 and after midnight, fades in between). The store and bench screens asking the rules. The hotbar's slots: anything that can be held goes in the slot asked for, moves between slots, makes new food take the place of food and the staff move aside with his hand staying on it, and is refused for what cannot be held, what he has none of, and a staff with no free slot to go to. The bag screen's dragging: onto a hotbar slot, along the bar, off it, onto a quick slot, what cannot be dragged where, a press that does not move only choosing, taps on empty and filled slots, and the slot and quick item keys |
| `tests/upgrades.ts` | The table: both kinds, gold and materials that are real items, words that fit the order book, and exactly one look in the tower room and one on the hill for each, blocking nothing (and the ones on the tower itself lying flat, `liesFlat`, so they throw no shadow); the book can be walked up to. Ordering: each refusal (unknown, gold, items, locked, far, busy, done, closed in the evening and once Isolde is dead), paid at once, not built the same day, built on the next with the bigger mana and health bars, once, the order kept through a save, and an older save given the empty slot. What each gives: the rune door's faster mana, the still's half brew and the rack's one more from the same spot with the same luck. The order screen only asks, and closes |
| `tests/story.ts` | The story table: every beat points at something that exists and its lines fit, both leading paths are clear and join their villager's route, what a name may be. A plain world has no story. A new game played through the arrival: four runes and one rune slot, the walk in, Maren's welcome, naming the town once, her waiting for a mage who lags, the square, meeting the five, Wick's lantern, following him down the lane, the tower's card and the bed. Sleeping early and going on ahead of Wick. Days 2 to 7 beat by beat (Old Fen's warning and the defenses on day 3, the first night's beats and its morning page on day 4, the night's beats asked for again on day 6 and 7), with no Old Fen scene on day 2, the tally, a save mid-story and a version 7 save |
| `tests/raiders.ts` | The monsters made for the raids, each alone on an open field: the Dusk Moth flies, is grounded while Wet and flies again once it dries, and nothing else flies; the Bark Ram's hit on a wall of the town's does its damage times its siege and on a person its plain damage; the Balm Toad mends the monsters round it, hurts nobody, never mends past full health or the town's side, and croaks only while one near it is hurt; the Briar Mother slams, then calls two Bramble Imps beside her, and calls four in all; the Slag Golem hurls a boulder at somebody far off and stomps everybody in its ring close up |
| `tests/defense.ts` | The ward table and the raids hang together and the night ends before 1 AM. The raids: the same day always gives the same raid, three raids or more with their own ids, every wave of every night from day 4 to day 16 comes in at two gates or more, one boss alone in its row in the last wave (`bossOf`), three kinds of monster or more in each, every monster row comes on some night, no two raids running bring the same monsters, each raid weak to three elements or more and no element the answer to 60 percent of it, the first raid less than half the next with its boss at half health, and a raid's second time round grown by one in each group of two or more and its boss by `ROUND_BOSS_HP`; a trap's fire doing half to a monster that resists fire and double to one weak to it. Every monster row, marching alone from every gate, reaches the inn's door, and a boss's feet are no bigger than a monster's. A night nobody defends: the monsters come in at three gates or more, break the door, and the boss arrives and falls once. A night nobody beats but the inn still stands: the clock waits at its last minute while the boss stands, and once it falls the night ends and the rest run. Day 3 unlocks defenses. Placing: the item leaves the pack, the 2 by 2 square snaps to the tile grid in front of the mage, each refusal, the limit. Making: the cost, the item on the hotbar, the action key setting it down and the staff taken up again after the last one. Taking one back, by asking and with the interact key, Old Fen's two deeds. A trap's three bursts and its hit; a ward slowing a monster. The defense day: no bed, the bell, everyone inside by dusk. Dusk: the mage brought to town, the inn's door, the exits shut. A night nobody defends is lost (a hurt villager dies, gold is taken, the next day begins); beating every monster wins it with the reward and a heart from everyone; holding out until the end wins it and the monsters run. Two barriers across the east road make the way longer and a walled-in monster breaks its way out. A barrier is a wall to both sides' eyes and only to the other side's shots: `crosses`, a marching monster passing over the mage behind a barrier and going for him once he steps out past its end, never standing against the wall staring at him, and the mage's fireball flying over his own barrier onto the monster behind it. A knockout on the night losing it (the door down, everyone inside hurt, gold taken, up again in the morning), a save in the middle of it, and the bag's Craft tab. The signs of the night: the morning page, the scout the first time he is in town and the gate again at the bell, each once, none at the bell when he is away from town, kept across a save, and an older save given the slot. The rest until dusk: by the bed on a defense day before 6 PM it jumps the clock to 6 PM and fills health and mana; not on an ordinary day and not away from the bed. A mud moat: earth on a trap's ground or water on a ward's makes none, earth on the ward's makes mud that keeps across a save, a monster in it is Muddy (and stays so while it stands there) and one outside it is not, and the mud dries once. A wall spell in the march's way: a marching monster passes over the mage behind his wall, and goes for him once it is gone |
| `tests/week.ts` | The whole first week played from New game by the bot as a player who prepares: seven days, each ended (in bed but for the two nights, day 4 and day 7, held) and the eighth morning reached, the story run out, the bot stuck at most three times and never knocked out, every request but at most one done, at least five spells found, at least 60 gold on the last morning of preparing, at least three defenses set, day 7's night won with at most one monster of its raid left (one may still be walking in when the night ends, depending on how the bot's fights fall) and at least half the inn's door; the first night on day 4 won with every monster of its raid killed (and any imps its boss called), at least one defense set and at least 60 percent of the door left |
| `tests/jumps.ts` | The Jump to menu's points (`src/dev/jumps.ts`) and the Cheats menu's table (`src/dev/devMenus.ts`): no point twice, the end of the arrival first, every morning from day 2 to day 8 and the evening before each defense night there, each point loads as a save into a World of its own, is on its day, is a morning at home where it says so, plays on and saves again, and the evening runs into the night; every cheat runs and leaves a World that steps and saves |
| `tests/snapshots.ts` | The snapshots (`src/dev/snapshots.ts`) and moments (`src/dev/moments.ts`): every recipe plays on its jump point, no id twice, each id can stand in a link and each label fits its button, each snapshot loads as a World of its own with the mage on his feet, plays on for 600 steps and saves again; `forest` and `beach` are in their areas, `mine` on floor 1 and `mine-deep` on floor 6, `raid-eve` in town with the night still to come and `raid-night` ringing the bell within half a minute; a recipe from a missing point or with a bad script line fails naming itself; `snapshotInLink` reads `#snapshot-<id>` alone or after other parts of the link and gives null for none. A moment is named for its day, hour and area and fits its button, its code starts with the mark, is smaller than the save, comes back the same (also with spaces and line breaks in it), and a cut code, other text or a code with no save in it is refused; the kept list is newest first, never longer than `MOMENTS_KEPT`, reads back what it wrote, and reads any other text as an empty list or only its good entries |
| `tests/script.ts` | `script/script.json` has no problems and holds exactly the catalogue's entries, every entry says what it is for the editor, a key in square brackets is a real action, the check names each kind of problem, reading an entry (and a missing or empty one), the tables carry the script's words unchanged, any line a villager says may name the town, the file is laid out as the sync writes it, and the sync: an empty page gets the file, an edit is taken and the push after it only moves `game`, a push before the pull leaves the edit alone, an edit that does not fit and one the file also changed stay on the page, a changed file line reaches a page nobody edited, a stale catalogue row is corrected and a stray document removed |
| `tests/data.ts` | Table ids are unique and every reference in a row exists (items, runes, tags, sprite files, plants, each villager's two sheets, and the props a request reads by stage or state or sets alight, which must catch fire). No two spells share a combination, every spell is found by its runes in either order, every rune alone is a spell. Every crop's seed and item exist and each of its pictures and both soil pictures are files. Each monster's numbers make sense: a drop's count, one weak element and one or more resisted elements, never the same one, a mender that mends and hurts nobody, a siege above 1, and a boss whose order names every one of its moves, whose body is bigger than a monster's, whose caller move calls a real monster that is not a boss with sane caps; the bosses are exactly the Briar Mother and the Slag Golem. The mage has a clip for each action (walk, carry-walk, levitate-walk, guard-step, dodge step, throw, channel, cast-walk, cast-strafe, knockout, eating) and each monster its six (a boss: idle, walk, hurt, death and a wind-up and an attack for each move; a flier also `soaked`), and each clip's sheet exists at the size its layout says. The mage's carry and levitate standing sheets have a frame per direction |
| `tests/sound.ts` | Every sound and track row names a real file and a track's loop is inside it, each event makes its sound once per step (a fireball's charge, whoosh and bolt sound, burst and hit, a cast heard as one sound per element and then its shape's (none for a Wall), a monster's poof, with the pickup of a drop allowed to join it since drops are by chance, every monster's own attack sound as it strikes (a boss's by its move, each distinct), a boss's boulder landing, a called imp rising, a boss arriving and falling, a weak and a resisted hit's own sounds, and the clink of a hit on the Shell Crab's shell; a monster noticing, or a crab tucking in, winding up, a glob landing, a monster at a gate, the mage knocked out and waking, locking on and off, taking something in hand, gathering, sowing and harvesting, a drop landing once and caught with `drop-collect` in place of `pickup`, catches in a run climbing in pitch to a top, the knock for anything refused, a find, a hint or story card, a heart gained, a request pinned up or moved on, a sale, the bed's lullaby and the morning's bells, and the defenses made, spent and slowing), `ambientSounds` (the sea on the beach, a shut crab scuttling only within hearing, the crab dazed, the cauldron only while a brew is not ready), sand's own footstep, a dodge's whoosh alone when it cuts a cast short, `iris-close` on `area-leaving` and `area-change` on `area-changed`, footsteps keep time with the walk and follow the ground underfoot, every villager has a babble voice of their own with five real syllables, a letter is a syllable and a space is not, a line babbles the same way each time within the voice's spread and pace, a question lifts, the title screen asks for its own track once and plays the menu sounds, a menu step's sound is select for a choice that leaves the menu open, the tick for a move, and the open, confirm and close sounds otherwise, the music follows the area and the hour and turns to the battle track on a defense night, the tower's room has the `home` track and the `hearth` crackle (asked for once, and stopped at the door) and nowhere else has an ambience, the defenses' and the night's sounds, menu sounds, and playing sounds leaves the World unchanged |
| `tests/lab.ts` | The asset lab's catalogue against the real `assets/`: every PNG, mage clip and effect is listed, every frame the lab draws is inside its sheet, made-up sound tables and character sheets are picked up, tweaks keep object identity and undo, every JSON asset is written back byte for byte and a tweak is a one-line diff, the save endpoint refuses anything but existing JSON under `assets/`. The test ground: its targets stand free near the mage, every spell, in every shape, casts from its presses without fizzling, dead dummies and healed villagers come back, slow motion keeps presses. Two properties: written JSON always parses back to the data, and any run of tweaks can be undone |
| `tests/furniture.ts` | Moving the tower room's furniture: exactly the rug, armchair, plant, bookshelf, bench, bed and tea table move, each fits its own spot, and an untouched room is the fixed area. A move lands on the room's grid (`assertOnGrid`: the corner of its square of floor on a crossing counted from the room's corner, or flush with the right or bottom wall), is seen by walking and by the bed's and the bench's reach, and leaves the fixed area alone; a save keeps the layout and an older save gets an empty one; tidying. Refusals: not furniture, on another piece, the fireplace or the mage, across the doorway (`way`), only from inside the room, tidying while he stands where a piece belongs; pushed at a wall it stops against it; the rug lies under furniture. 600 random moves (a fifth as many at the quick depth) leave every piece on the floor and clear of the others, the mage on free ground and the door, the bed and the bench in reach. Lifting: interact lifts a piece with no other use (the button says Lift) and the aim-lock key any piece, the bed and the bench keep their use, nothing is lifted from outside the room; in the air the piece is out of the room and nothing has moved yet, the key and the touch button set it down, its square is ahead of him on the grid, he only walks (cast and aim lock turn it, runes and quick items do nothing), dodge sends it back. Walking it over: where it would land follows him and the way he faces, it is set down there and turned as it was turned, and stops flush at a wall. Where it cannot go it stays in the air: across the doorway, onto the fireplace, back while he stands where it stood, and the `move` act while a piece floats. What ends the spell: leaving the room, the end of the day, putting all back; a save keeps it in the air and an older save has nothing there. Turning: a turned piece's picture and ground, kept through a save and a later move, a facing with no art refused, the unmended bench turning with its broken picture for each side, and a piece in the air going round its facings without a sound. The sounds of lifting, turning, setting down, sending back and a refusal |
| `tests/menus.ts` | Menu routing: each key opens its own menu with nothing open, the craft key only once there is something to make, only a menu's own key shuts it, the requests key opens the quest log over the board, an overlay that is not a menu takes no menu key, and a menu opened over the game sounds once |
| `tests/menuFeel.ts` | The menu highlight: it pops and flashes when it lands and comes to rest, one that stayed put does not move, one that left and came back pops again, choosing dips every highlight, a slow screen sees the same motion in the same time, and a highlight held still is at rest when it lands or is chosen and pops again once let go |
| `tests/ink.ts` | The ink outline: one pixel gets a plus or a ring of ink, holes are inked, a tinted line is a dark shade of the art beside it, a path gets the style of its longest matching prefix, and for random pictures exactly the clear pixels touching the art turn to solid dark ink while the art never changes. `assets/ink.json` names real folders and files, and every frame of every inked character sheet leaves a clear pixel around itself. `stripOutline` clears a picture's dark rim and leaves its light inside and a dark line inside it |
| `tests/models.ts` | The model files in `assets/models/`: the files there are exactly those `npm run models` writes, byte for byte, so a model changed in `art-src/models/models.ts` without running it fails; every hand-made model reads back from its file as the faces, windows, shades, sway and pictures it was made with; Khronos's glTF validator (`gltf-validator`) finds no error and no warning in any file |
| `tests/shapes.ts` | The HD stage's shapes (`scenes/shapes.ts`, `assets/props/shapes.json`), with the model files read from disk: every prop sprite in `assets/props/` and every tree stump has an entry, and so does every sprite an area places (in any facing); every entry names a real sprite and a known shape; a `model` entry has a model file, and no entry but `model` and `box` has one; every box sprite an area places has a box file fitted to the size and foot point it is placed at; a box's depth, turned any way, is more than nothing and less than its sprite's height less four, and its box has faces; flat things, the plots' soil (`ground`) and decals lie flat (`liesFlat`) and throw no shadow, and the rest do not. New prop art fails here until it has an entry |
| `tests/iris.ts` | The crossing's circle (`scenes/iris.ts`): no circle when nothing is crossing or opening, the radius for the whole screen reaching the furthest corner, closing only ever shrinking, holding round him for a few steps and all but shut at the end, opening from shut, only ever growing, holding and ending near the whole screen, a crossing winning over an opening still going, and the hold as much bigger as the stage is inside a room |
| `tests/properties.ts` | Property tests, below |
| `tests/layers.ts` | The import rules, read from the import lines under `src/`: `src/game/` imports nothing from the engine, the scenes or the dev tools, `src/engine/` nothing from the rules or the scenes, and inside the rules only `save.ts` imports `world.ts` for more than its types, and only `world.ts` imports `defense.ts`; `bag.ts`, `here.ts`, `clock.ts` and `calendar.ts` import only the maps and tables |
| `tests/e2e.ts` | `npm run test:e2e`, in four parts that each start from a game of their own: `scripted` (on the stopped clock), `keys` (real keys and the mouse), `touch` and `title`. With `E2E_PART` unset all four run in turn on one page; `E2E_PART=keys` runs one alone, as CI does. The dev build in headless Chromium, at 640 by 384, boots with no errors and draws, a script leaves the browser's World identical to Node's, effects start, the bag's Craft tab is not there until day 3, then opens by its key and makes a trap, which is set down from the hotbar with the action key, the day of the night shows its morning page and the scout and dusk cutscenes, each holding the World until it is read or cut short with cancel, dusk on day 7 puts everyone in the inn and brings the first wave, a fight warns, hits, pauses the World and starts a spark, a fizzle puts a line on screen, the grimoire opens and shuts, using the board opens the request board, a note is taken and shows in the log, the pause menu stops the World and closes by key and tap (its first button is tapped at y 180, where it sits in the dev build's taller pause menu), the road leads to the forest, a herb is picked, its pieces are on the ground and in the air rather than in the bag, then fly in with one note and the same World as Node, the bag screen opens and closes, the store opens at its stall and Enter buys, the bench is mended and brews from its screen and the potion is taken and drunk, talking to a villager opens the talk box, the line is babbled in their voice, and confirm closes it, real key presses walk, dodge, press a rune, cast, pause and open the bag, a click on the rune bar presses a rune, a click on a hotbar slot takes it in hand (and no rune is pressed without the staff) E, the number row and the mouse wheel take slots in hand, a real mouse drags bread from the bag screen's pack onto the hotbar, along it and off it with the staff kept in hand, and real touches with the clock running: the dodge button dodges without casting and interrupts a cast, open ground casts nothing, rune buttons and Cast make a spell, with runes pressed the cast button flicked up casts a bolt, flicked left casts the same runes again as a spray, flicked up and a little left a wall, and flicked down nothing, the stick walks while another finger dodges, the bag, grimoire and pause buttons open and close their screens, and Use talks to a villager. Sound: audio starts as the page opens (the test browser allows it), every sound is decoded, the town's music loops, a cast is heard, signal reaches the output, and M mutes and unmutes it; the title screen plays its own track and a new game goes back to the town's; Options over the pause menu makes the opening sound and choosing a key row the select sound Then the day loop: the title screen with no save, a new game saving its first morning, the bed asking, sleeping into the summary with the morning saved, leaving mid-cast and Continue after a page reload giving the identical World, Save and quit, and New game asking twice. The dev build's playtest menus: Jump to on the title starts the morning of day 3, and Cheats over the pause menu adds 100 gold. The options menu opens over the pause menu, and a volume and a key changed there are in the browser's storage A new game opens on the story's card, which holds the world until it is read; Maren's welcome ends in the naming screen, which cannot be closed without a name, and a typed name becomes the town's. The garden: an earth spell on the hill makes a plot, a seed is sown and watered, and two watered nights later the crop is picked, lands and flies into the bag with a note |
| `tests/shadows.ts` | The light the ground shadows fall by (`scenes/shadows.ts`): the light at the named hours, no jumps from minute to minute, a steady swing from west to east through the day, shortening all morning and lengthening all afternoon; the props listed as flat exist and lie flat (`liesFlat`), and standing props on the maps do not |
| `tests/groundView.ts` | The part of the kept ground picture a camera window copies (`windowOn`): a window inside the picture is copied whole, one at an edge or larger than a small area's picture is cut to what is there, one that misses copies nothing, and wherever the window is the part never leaves the picture |
| `tests/settings.ts` | The player's settings: the default keys, rebinding and its swaps, fixed keys refused, no key on two actions, what survives storage and broken stored text, the options menu fitting every screen shape with every row reachable, and changing a volume and a key through the menu |
| `tests/touch.ts` | The cast button flicked up, at 120 degrees, at 150 or left casts a bolt, a wall, a ring or a spray, 14 degrees off each way still does, every way is up and left of the button, down and right cast nothing, and a finger that hardly slid casts the runes' own shape; it has its fan only with the staff in hand and runes pressed (cast already too), and never as the use button. The touch buttons on every screen shape from 4:3 to 21:9: all of them are whole on screen and right of the middle, none overlap, every pixel drawn on a button presses it and nothing beyond its slop does; the hotbar's six slots are whole on screen, clear of the stick's side and of every button's reach, and a tap on one is that slot; what a tap means (`tapTarget`), with touch buttons and with a mouse: each button, hotbar slot, quick slot and rune slot is itself, the rune bar takes no touch while the rune buttons are up, and a clear button that is not shown takes none. The big button is the use button beside a villager and the action button with runes pressed or nothing in reach; the clear button shows only with runes pressed. |
| `tests/labBrowser.ts` | Also `npm run test:e2e`: F2 opens the lab over the game, it lists every asset in the build, every effect, clip and sprite folder draws, a tweak by hook and by typing changes the picture at once and can be undone, tweaks survive closing the lab, a spell cast in the test ground goes off and hurts a dummy, a real key tap at quarter speed is not lost, the game underneath does not move, `#lab/...` opens one entry, the Hitboxes switch draws the boxes and lists their colours, the aim lock key takes a dummy, and the player build has no lab; a sprite is shown with its ink outline, plain with it switched off, and re-inked when `ink.json` changes |
| `tests/editorBrowser.ts` | Also `npm run test:e2e`, the third part (needs `npm run build:editor`): the built script editor page in headless Chromium with a stand-in for its database. Every group has a stage, every entry's "Show in the game" puts it on its stage and a picture is drawn for it, typing in a line changes the picture and is saved, a click on the naming screen's button closes it, stages out of sight have given their canvases back, and the page reports no errors or warnings |

The core rules are covered by property tests ([fast-check](https://fast-check.dev)). A property is something that must hold for every input, and the library plays random games looking for one that breaks it, then shrinks it to the smallest failing case and prints a seed to replay it. `FC_RUNS=5000 npx tsx tests/properties.ts` runs more games than the default 150 per property, and `FC_ONLY='<part of its name>' FC_SEED=<seed> FC_PATH=<path>` (all printed with a failure) replays one property's failure, from CI too. `TEST_DEPTH=quick` (read in `tests/helpers/depth.ts`) plays 30 per property instead, and shortens the hand-rolled random loops in the other tests the same way through `tries`; CI uses it on a pull request. `PROPS_PART=1/4` checks only every fourth property, from the second on (`npm test` splits the file this way). A new core rule should arrive with the property it must keep.

| Property | Over |
| --- | --- |
| The world stays sound: while an aim lock holds he faces his target on every live step outside a dodge, a lock is only taken on a foe within reach and never held by a knocked-out mage, the mage is never inside anything, never moves faster than a walk unless dodging and never faster than a dodge, his velocity never snaps while walking, a dodge runs its full length and is reported once, through a cast he only shuffles and never turns unless locked onto a foe (or Use turns him on the step it goes off), a wall spell's pillars stand on standable ground clear of everyone and none outlasts `WALL_STEPS`, HP and mana stay in their bars, no dead actor is left standing, no shot leaves the map, the combination holds no more runes than he has rune slots (at most two) and never a locked one. Monsters stay on standable ground clear of everyone and never move faster than a lunge plus a shove. No monster hit lands without its full wind-up. Every hurt is reported as one hit with a fitting tier, and only the mage's hits pause. A frozen step changes nothing but the pause itself, and a step of a crossing changes nothing but its count until the last, which puts him in the other area. The mage is knocked out exactly when at zero HP | Random sessions of presses (runes, shapes among them), from the town square and from beside the monsters with random HP |
| A fight replays from its seed and survives a save at any moment | Random sessions beside the monsters, and cut points |
| No monster is ever in the town outside a defense night, and on one only the night's own (`night:N`); no brain belongs to the town outside one | A new game or a plain world, a random day (1 to 9) and hour, a random session, then left alone past the next morning, through the night on a defense day |
| Every hit pause, slow-motion beat and knockout ends | Random fights, then standing still |
| Any mix of terrains at a tile's corners draws: the bottom layer leaves no gap, only sand, dirt, cobble and water are laid over another, a tile of only sand and water is one cell of the shore sheet, otherwise the top layer is the highest terrain present, and the answer never changes | Random corner terrains |
| A harder hit never gets a lower tier, and tier 3 is exactly a finishing kill | Random amounts |
| The same seed and the same presses give the same game | Random sessions |
| A World saved and loaded at any step plays on identically, and holds nothing JSON cannot | Random sessions and cut points |
| Time only runs forward, one step at a time. The clock never leaves the day. A day ends only by sleeping at a bed or at 1 AM, and the morning after finds the mage home, on free ground, at full health, with full or half mana (plus at most the one point that may come back on the waking step), at 6 AM or 10 AM | Random times of day and sessions that try to sleep, at the bed and away from it |
| Left alone, a day ends at 1 AM to the step | Random times of day |
| Real save text loads back as the same World and plays on identically through a night | Random times, sessions and cut points |
| Reading a save never throws, whatever the text, and gives a World of this version or nothing | Random strings, random JSON, real saves with a piece overwritten |
| Every cast that starts ends exactly once: it goes off exactly its cast time later in steps really played, or a dodge cancels it or a knockout drops it and it never goes off. Exactly the casts that were not cut short go off | Random sessions |
| Mana only moves as the rules say: a cast costs exactly its spell and never starts on too little, a meaningless combination costs the fizzle, and it comes back through a `mana-restored` event or by itself, a point at a time, never during a cast and never twice within `MANA_REGEN_STEPS` | Random sessions, half starting with one rune slot |
| Each spell is discovered once and pays its XP once, a spell that has gone off is in the grimoire, the cast is always the spell the runes make, a locked rune is never pressed, a rune is unlocked exactly when its XP total is reached, and XP alone opens no rune slot | Random sessions, half starting with one rune slot |
| The skill tree keeps its books: a level-up only when the level rises, each skill learned once and only after the one above it, a point spent for every skill in a new game and never more than the level gives, health and mana raised by exactly what the skills give, and the second rune slot open exactly when Twin runes is learned | New games given random XP and asked for random skills |
| The order two runes are pressed in never matters: the same events and the same World either way, and the spell is the one the table gives for the pair | Every pair of runes, random seeds and facings |
| A standable point is on the map, out of water and clear of props, and `canStand`'s strips give the same answer as checking every solid prop, along rows of points across and beside random props of every area. A move goes all the way or not at all on each axis and never ends somewhere unstandable. A shot stops at least wherever walking is blocked, and over free ground only at a prop with a `hit` box. Two actors never overlap | Random points and moves in the town |
| Villagers stay on the leg of the route they are walking, never stand in the mage, keep `PERSONAL_SPACE` from him (no step brings them inside it, and once inside he only steps away), never move faster than their walk except across a night, their records match their actors, and the dead stay dead | Random sessions with the clock jumping, nights passing and villagers being hit and healed |
| Left alone, every living villager ends up at the spot the hour and their health call for | Random sessions, then a random hour |
| Friendship matches a simple model, stays between zero and five hearts, and is reported exactly when it changes | Random gains and losses |
| A dodge from any spot, in any direction, at any run-up speed and with anything held never ends a step inside something, never goes further than its speed curve, and never passes through ground he could not stand on | Random spots, facings and held directions |
| No damage of any size or tag lands on the mage in the first part of a dodge, and the same hit lands once the window has passed | Random moments, amounts and tags |
| A shot fired from anywhere bursts exactly once, within its range, and lands an effect only if it hit something | Random spots and facings |
| A shot that crosses any part of a monster's body lands on it (hurting it, or bouncing off a shell), on the near side, and one that stays clear of the body does not | Every monster, random offsets, from both sides |
| A monster takes double from its weak element, half from one it resists and the plain damage from the rest (with a `bite` counted only on its weak element), the hit says which and never both, and a boss is never shoved | Every monster, every element and `force`, random damage and bite |
| A shell turns away every hit and shove while its owner is tucked in, and none once it has opened to attack: `shelled` is true exactly for a shelled row in `idle`, `notice` or `approach`; then an effect from the other side leaves it unhurt and unmoved and reports one `hit-blocked` when it carried damage or a push, and never with `actor-hurt`; otherwise damage lands as usual | Every monster in every state, every tag, random damage and push, from either side |
| A shot leaves as a unit vector along the facing or inside the aim cone, at the foe exactly when one is inside the cone and in range, and never at his own side | Every monster at random angles and distances, every facing |
| A fireball thrown at a lone monster inside the aim cone and in range hits it (hurts it, or bounces off its shell) | Every monster, random angles and distances east and west |
| A shot flies over what its caster's side has built, and lands on what the other side has | Every monster east or west of the mage, with an obstacle of either side across the line between them at a random distance and offset |
| Walking between areas, the mage always arrives somewhere he can stand and not on an exit, each change is reported once, he changes area only on the last step of a crossing, every crossing starts with its `area-leaving`, and no shot follows him | Random sessions starting at every doorway |
| A gathering spot pays out exactly when it is ripe, spilled on the ground, with a count its row allows; it grows back on its day and picking one never changes another; the bag and the ground together hold exactly what the events say, through saves and items taken out; the trip is never more than the bag and ends at home | Random runs of picking, nights, saves and selling over every spot |
| Trading, mending, brewing and eating never make or lose anything: gold and every item count move exactly as the step's events say and never go below nothing, a purchase costs its price and only while the store is open, there is one brew at a time and only on a mended bench, it is ready exactly when its minute comes and says so once, nothing is taken before then, he only ever eats something he has and only at an amble, the bars never overflow, the quick slots hold two different usable items, and all of it survives a save | Random runs of menu requests (real and made-up items, recipes and repairs), quick-slot presses, dodges, walks, jumps of the clock and trips between the stall and the bench |
| Buying and selling back never turns a profit | Random runs of trades from random purses |
| HP never leaves its bar, `hurt` and `mend` report exactly what changed, the dead stay dead. Damage only crosses teams, healing does not, each death is reported once, and the hurt and healed events add up to the HP. A push never moves a friend, never goes further than it says, always moves away from its source and never leaves anyone inside anything | Random amounts and random effects |
| Clear drops the runes and the shape pressed and touches nothing else, and a cast after it has nothing to cast | Random sessions, then a clear |
| What the use hint promises is what the interact key does: with a hint a press reports the matching interaction (or the take-back), and with none it reports nothing | Random spots beside villagers and usable props in the town, the forest and the beach |
| The hotbar follows the bag: always six slots, no item twice, none that has run out, the staff and every defense owned on it, and with something other than the staff in hand no rune is pressed, no cast starts and nothing fizzles | Random sessions (now with hotbar presses in every session of this file), items turning up in the pack, items put on and taken off the bar or put in a slot of their own, slots picked; putting an item in a slot never takes what was in his hand out of it |
| Placing and taking back defenses keeps the books: every ask gets exactly one answer, placing takes exactly one of that defense from the pack and a refusal nothing, taking one back returns it or nothing, the refusal is the one `placeRefusal` gives, a placed defense stands on clear ground off the inn's doorstep, and never more than ten stand | Random runs of placing each defense anywhere in the town facing any way, taking back, and items given |
| Whatever barriers stand, there is a way to the inn from both gates and from anywhere a walker can stand, every step of it is nearer the inn, and following it ends at the inn's door | Random sets of up to twelve barriers, random starting points |
| A defense night always ends: it is decided once, the day ends after that and before 1 AM with the matching reason, nobody leaves the town meanwhile, the next morning finds the mage home and whole on day 8, no monster, door or barrier of the night is left on the map, and every villager is back unless the night killed them | Random defenses, random held play looped through the whole night, random starting HP (a tenth of the usual runs: each plays a whole night) |
| No press is lost in a hit pause: whatever is pressed while the world stands still is played on the first step that moves, and only once | A pause of 1 to 12 steps, any step of it, any kind of press |
| Whatever the player does in a new game, the story stays whole: the beat is always one of the table's, the town is named at most once with a name it can carry, whoever is leading is alive and on open ground, a night ends the arrival, a rune once known stays known, a rune slot once open stays open and holds the combination, what the screen reads never fails, and the World saves and loads | Random walks, presses, names, jumps between areas and nights passing |
| Requests keep their books: a request is only ever open between its days, ends once and stays ended (a daily job can be asked again on a later morning, and each asking ends once), pays exactly its row through `grant` and friendship and pays once, its progress never passes what it asks, what it put on the map is there exactly while it is open, and a prop's stage is always one it has. With daily jobs on, never more than one board job and one asked job are open; with them off there are none | Random sessions of casting at the request props (the washing line and the trough among them), talking, taking, handing over items and nights passing, starting on any day, with daily jobs on and off |
| The garden keeps its books: plots are made only on open grass by the tower and never more than `MAX_PLOTS`, a plot stays a plot, a crop grows at most a day at a time, only over a night and only if it was watered the day before, never past ripe, the soil dries overnight, each sowing takes one seed, a harvest gives a count its row allows, the use hint says exactly when the interact key sows or harvests, and the garden survives a save | Random plots at any point of a crop's life, random sessions from beside them on the hill, and nights passing |
| Wood cutting keeps its books: cuts only ever go up to a tree's toughness, a tree comes down only with a `tree-felled`, falls once and gives a count its row allows, the wood of every felled tree is in the bag or on the ground and there is no wood without one, a stump stays down until its days are up and grows back only overnight, a cut does not heal within a day, and no tree outside the forest is ever cut or felled; the World survives a save | Random visits beside random trees of the forest, the town and the hill, at random offsets and facings, with random sessions and nights passing, the wind rune awake |
| Drops keep their books: nothing spilled is lost or made (the bag and the ground hold exactly what was spilled), ids are never shared, a piece flies only after it has landed and settled and only from within `PULL`, a piece at rest is on ground it can stand on, walking to each piece collects them all, and a new day sweeps the ground | Random spills of herbs, wood and shells at random spots in the forest, the beach and the town, random sessions, the day rolling over |
| However the furniture is floated, turned, set down, sent back, moved and walked around, the room stays whole: every move lands or is refused (never both), a refused one changes nothing, walking moves nothing, with a piece in the air the keys do nothing else (no interact, no cast, no dodge, no mana spent) and it stays in the air until it is set down or sent back, only setting it down moves it, lifting moves nothing yet, the piece in the air is not in the room, `roomFault` finds nothing wrong, every piece set down has its square's corner on the room's grid or lies flush with the right or bottom wall, and the save keeps it | Random runs of moves of any piece to any spot and facing (the bench mended or not), walks, tidying and presses of the floating spell's keys (interact, aim lock, cast, dodge) facing any way, inside the tower room |
| Tower upgrades keep their books: an order is placed only at the book, one at a time and never for one built, costs exactly its gold and a refusal nothing, gold never goes below nothing and matches what was given less what was spent, nothing is built twice and only after a night, and the maximum mana and health are exactly the base plus what the crystal and the pot give | Random runs of orders (real and made up, at the book and away from it), nights, gold and materials given, the clock set, and the bench mended |
| The tide never leaves anyone in the sea: from any minute of the day, at any spot on the beach, through random sessions with the clock jumped on hours at random, no walker stands in water, only sand ever becomes water, and every banked pillar is Earth and holds ground the tide reaches, and stands only until the sea goes back down past it | Random sessions on the beach and clock jumps |
| Effects always show a frame their sheet has. Random numbers stay in range and replay from their seed. The bag never goes below nothing and matches a simple model | Random inputs |

`npm run typecheck` type-checks the game, the tests, the TypeScript in `scripts/` and the model sources in `art-src/`, with the rules in [Strict types and the lint](#strict-types-and-the-lint). `npm run lint` runs ESLint. CI (`.github/workflows/ci.yml`) runs on every pull request and push to main, and by hand (Actions > CI > Run workflow) on any branch, as eight jobs side by side, so a run takes as long as its slowest job rather than all of them in a row. A pull request gets a lighter pass: `TEST_DEPTH=quick`, so the random tests play a fifth as many games, and only the player build. A push to main or a run by hand plays every test at full depth and makes every build, so a rare case a quick pass missed still shows on main.

| Job | Does |
| --- | --- |
| Type-check, lint, builds | `npm run typecheck`, `npm run lint` and the player build; on main also the native build for the apps and the one-file build |
| Rules in Node | `npm test` |
| Browser test (e2e scripted), (e2e keys), (e2e touch), (e2e title), (labBrowser), (editorBrowser) | One job each: builds the page the test needs (`npm run build`, or `npm run build:editor` for the editor), installs Chromium's headless shell (the download is cached between runs, keyed on the Playwright version; the runner image already has the libraries it needs) and runs that one test, or for `tests/e2e.ts` one of its parts (`E2E_PART`) |

`npm run test:e2e` still runs the three browser tests in turn on one machine, the game's test whole. On GitHub's runners the browser draws the 3D stage in software, so a frame costs far more than on a real screen; `tests/e2e.ts` therefore opens the game at 640 by 384, the game's own size, which draws about three times faster than the 1280 by 768 the other drives use, and the editor test puts each of the script's entries on its stage and reads its picture in one call to the page. A change that touches only Markdown or `docs/` skips CI. The Release workflow (see [Releases and the apps](#releases-and-the-apps)) also builds the `.exe` and the APK on a pull request that touches the apps' files, so a broken package shows before it merges.

### Strict types and the lint

Nobody reads this code line by line before it merges, so the compiler and the lint act as its reviewers. Two layers check every TypeScript file in the repo, and each one fails CI.

```mermaid
flowchart LR
  code["src/, tests/, scripts/, art-src/"] --> tsc["tsc with tsconfig.json<br/>strict, noUncheckedIndexedAccess,<br/>no unused names, every path returns,<br/>override marked, no switch fallthrough"]
  code --> lint["ESLint with eslint.config.js<br/>no any, no as, no !, every switch case named,<br/>no comment that turns a check off"]
  tsc --> ci["npm run typecheck, npm run lint: CI"]
  lint --> ci
```

- `tsconfig.json` turns on TypeScript's `strict` family, plus `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noImplicitReturns` and `noImplicitOverride`. It covers the whole of `src/`, and `tests/tsconfig.json` adds the tests, `scripts/` and `art-src/`. With `noUncheckedIndexedAccess`, reading a list or a record by index (`list[i]`, `byId[id]`) gives a value that may be `undefined`, and the code must deal with that before using it.
- `eslint.config.js` (ESLint with typescript-eslint, using the type information) covers every TypeScript file in the repo and bans:
  - `any`, and anything done with an `any` value: assigning it, calling it, reading a field of it, passing it on or returning it.
  - Type assertions: `as` and `<T>`. `as const` is still allowed.
  - Non-null assertions: `!`.
  - A switch over a union that leaves out a case. A `default` does not count, so adding a member to a union flags every switch that does not name it.
  - `@ts-ignore`, `@ts-expect-error` and `@ts-nocheck`. Inline ESLint comments are off too (`noInlineConfig`), so no rule can be switched off for a line.

Both cover the whole repo, so new code anywhere meets them as it is written.

How the code meets the rules:

- Where the code knows a value is there but the types cannot show it (an index inside a list's length, the row of an id the code made itself, the state of an area every World has), it uses `must(value, what)` from `src/must.ts`. That makes the same claim as `!`, but checks it when the game runs, and a broken claim throws an error naming `what`. Lookups the rules make often have their own reader built on it, such as `stateIn(world, id)` for an area's state.
- In a loop by index, the loop reads the item once into a local and skips the turn if the item is missing. A `for...of` loop needs no check at all.
- Data that comes in from outside, such as save text, a JSON file, storage or the page, is checked by a type guard (`(v: unknown): v is T`) where it comes in, never cast. The shared guards are in `src/guards.ts`; a guard that knows one shape, such as `isEffectName` or `isActionId`, sits beside that shape. `scenes/shapes.ts` checks each entry of `assets/props/shapes.json` against the shape kinds as the game loads, and throws on one it does not know. Two guards accept a value they have only partly checked. In `src/game/save.ts`, past `sound`, a save is taken to be the World it claims to be. In `src/engine/assets.ts`, `assetData<T>` takes a JSON file under `assets/` to be the shape its reader names once it is an object: the files ship inside the build, and `tests/data.ts` checks the character and monster sheets against what the game reads.
- A string that should be one of a fixed set (a monster's state, a use hint, an action's id) is checked against a `const` list by a guard, such as `isMonsterState` or `oneOf(FACES, word)`, before the code treats it as that set. Where a rule takes a word from outside, the rule itself checks it: the `move` act's `face` is any string, and `moveFurniture` refuses one that is no facing.
- A table indexed by a small union, such as the hit tiers 0 to 3, is typed as a tuple of that length, so reading it by a tier needs no check. The 3D stage does the same with a quad's four corners (`Four<T>` and `eachCorner` in `engine/diorama.ts`) and the three sprite sheets, and keeps each shader's settings in a typed object, so no setting is read by a name it might not have.
- The page's own elements and the asset lab's inputs are checked for their kind as they are read: `elementById(id, HTMLCanvasElement)` in `src/guards.ts`, and `targetOf(event, HTMLInputElement)` in `src/dev/lab/dom.ts`.
- A page element is fetched with `elementById(id, HTMLCanvasElement)`, which checks its kind, and the dev hooks are put on `window` with `Object.assign`. Each hook's type is taken from the function that builds it (`DevHook` in `src/dev/hook.ts`, `LabHook` in `src/dev/lab/index.ts`), and `tests/helpers/window.d.ts` declares them on `window` for the browser tests and scripts.
- The tests follow the same rules. Loose JSON (asset files, an old save edited by hand) is read through `tests/helpers/json.ts`, whose readers check the kind of the value at a path and throw naming the path. `jsonCopy` clones a value through JSON and checks the copy is equal, so the clone keeps its type. Code sent into the page with `page.evaluate` runs in the browser, where `must` is not loaded, so it checks with `if (!x) throw` or `?.` instead; a function that tsx would rename is sent as a string, with its result type given as `page.evaluate<T>(...)`.

## Not here yet

Everything in the [design doc](https://claude.ai/artifact/PN9r1RSgLGPNMJTUWhc9RX) beyond walking between the town, the tower's hill, the forest, the beach, the mountain and the tower room, the mine (its floors, rocks, holes and lift, and its first band of monsters), gathering, trading at the store, mending the bench and brewing, ordering tower upgrades, eating and drinking, drops landing on the ground and flying to the mage, the herb garden, cutting wood with the wind, moving and turning the tower room's furniture, fighting the forest's three monsters and the beach's Shell Crab, the raids on the town with their raiders and bosses, casting rune spells, the grimoire, levels and the skill tree, requests, pausing, the day loop, saving, the defense night and the first week's story: villagers giving a spell hint outside a request, a keeper at the store, giving food to a villager outside a request, a saved combination (the R key is read by nothing), portrait art for villagers, monsters facing any way but south, what a knockout costs, dropping what is in the bag, tower repairs beyond the bench, more than two recipes, the mage's own clips for sowing and harvesting, a way to clear a garden plot, what the days after the first week hold (the days go on, with a night every third day and the raids coming round again), a defense night's monsters walking in from off the map instead of appearing at a gate, the mine's deeper bands (their own monsters and cave look; the deep band is a stand-in), a use for stone and crystal beyond selling them, quick items and muting by touch, room for a phone's notch at the screen's edges, and the Android Back button pausing the game. When one of these lands, give it its own section here.
