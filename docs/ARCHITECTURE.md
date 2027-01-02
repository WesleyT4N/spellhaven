# Spellhaven architecture

How the game is put together: this page is the map, and each system has a page of its own under [architecture/](architecture/). What each file is for is in [Folders](architecture/folders.md).

Keep them current: when a PR changes the structure described here (a new folder or module, a new system, a changed data flow, draw order, build step or test), it updates that system's page in the same PR. A page describes the code of the commit it is in. [CLAUDE.md](../CLAUDE.md) spells out which change touches which page. A readable, mostly diagram version for sharing is the Claude Doc [Spellhaven: Architecture](https://claude.ai/artifact/Rx8xwUH1ZccPYYdoNU7kRB); a change here updates it too.

It follows [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel)'s layout on purpose, so code and habits carry over.

## Pages

**How it runs.** [Assets](architecture/assets.md) · [Loop and screen](architecture/loop.md) · [The World and the step](architecture/world.md) · [Events](architecture/events.md) · [The day loop](architecture/day-loop.md) · [Saves](architecture/saves.md) · [Content tables](architecture/content-tables.md) · [The script](architecture/script.md) · [Where each system plugs in](architecture/plugging-in.md) · [Features in folders of their own](architecture/features.md)

**Places.** [Areas](architecture/areas.md) · [Hills and ledges](architecture/height.md) · [The tide](architecture/tide.md) · [The living ground](architecture/land.md) · [The weather](architecture/weather.md) · [The forest, the bag and gathering](architecture/forest.md) · [The garden](architecture/garden.md) · [Wood cutting](architecture/wood-cutting.md) · [The mine](architecture/mine.md) · [Drops](architecture/drops.md)

**The mage and magic.** [Actors and the mage](architecture/mage.md) · [Runes and the grimoire](architecture/runes.md) · [Levels and the skill tree](architecture/skills.md) · [Spells and the effect pipeline](architecture/spells.md) · [Lasting states and reactions](architecture/states.md)

**Town life.** [Villagers and talk](architecture/villagers.md) · [The town's memory and gossip](architecture/memory.md) · [Requests](architecture/requests.md) · [The story and the first week](architecture/story.md) · [Learning to cast](architecture/lessons.md) · [The last mage's trail](architecture/trail.md) · [The growing town](architecture/growing-town.md) · [Raising the tower](architecture/raising-the-tower.md) · [The quest tracker and the quest log](architecture/quests.md) · [The store, the alchemy bench and eating](architecture/store.md) · [Moving the furniture](architecture/furniture.md) · [Tower upgrades](architecture/tower-upgrades.md)

**Danger.** [Monsters](architecture/monsters.md) · [The defense night](architecture/defense-night.md) · [The way down to the mage queen](architecture/the-way-down.md) · [The duel with her](architecture/the-duel.md) · [The night she attacks](architecture/the-last-attack.md) · [Supper in the square, the ending](architecture/the-supper.md) · [Hit feel and the knockout](architecture/hit-feel.md)

**Screen, sound and input.** [Scenes, overlays and HUD](architecture/scenes.md) · [The HD stage](architecture/hd-stage.md) · [Ground shadows](architecture/ground-shadows.md) · [Ink outlines](architecture/ink-outlines.md) · [Sound](architecture/sound.md) · [Input and controls](architecture/input.md) · [Settings and the options menu](architecture/settings.md)

**Tools, tests and builds.** [Verification tools](architecture/verification-tools.md) · [Playtest menus, snapshots, moments and replays](architecture/playtest-tools.md) · [Asset lab](architecture/asset-lab.md) · [Explainer videos](architecture/explainers.md) · [Testing and CI](architecture/testing.md) · [Build and publish](architecture/build.md) · [Releases and the apps](architecture/releases.md)

**What is missing.** [Not here yet](architecture/not-here-yet.md)

## Overview

TypeScript and plain Canvas 2D, no engine, with the 3D stage the world is shown on drawn by [Three.js](https://threejs.org), built by Vite into a page with a handful of asset files beside it for the browser and the Windows and Android apps, and into one self-contained HTML file to download. The game opens on a title screen, which starts the play scene with a new or a saved game. Everything that changes during play is one plain object, the `World`. One function, `stepWorld(world, intent)`, advances it a step and returns a list of events. The play scene turns input into that `Intent`, steps the World, turns the events into effects and sounds, and draws what it finds. Nothing in `src/game/` draws or touches the browser, so the tests and tools run it in Node.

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
    systems["mage, runes, spells, effects, bag, drops, store,<br/>alchemy, furniture, upgrades, garden, land, weather, monsters, hit feel, villagers, memory, gossip, requests,<br/>one file per system"]
    areas["Areas<br/>area.ts, height.ts, areas/"]
    data["Content tables<br/>data/"]
    words["The script's reader<br/>script.ts"]
    world -- "stepWorld calls each system" --> systems
    systems --> readers
    world --> readers
    systems --> areas
    systems --> data
    data --> words
  end
  features["Features in folders of their own<br/>features/: wood cutting, the mine, the last mage's trail, the growing town, raising the tower, the mage queen's duel, the way down to her, the night she attacks, supper in the square, the casting lessons"] -- "its rules: content.ts, rules.ts, events.ts" --> rules
  features -- "its look: looks.ts, views.ts" --> draw
  scriptfile["script/script.json<br/>every line the player reads"] --> words
  scene -- "top overlay takes input" --> overlays["Overlay stack<br/>scenes/overlays/"]
  rules -. "read each frame" .-> draw["Drawing<br/>play.ts, worldLooks.ts, worldStage.ts, propStage.ts, groundView.ts, characterView.ts, hud.ts, day.ts, worldFx.ts, monsterView.ts,<br/>hitFeelView.ts, requestView.ts, towerView.ts, furnitureView.ts, gardenView.ts, landView.ts, weatherFx.ts, dropView.ts, iris.ts,<br/>particleFx.ts (spells and world effects as toon particles: particles.ts,<br/>spellRecipes.ts, spellBuilder.ts, worldRecipes.ts, propFx.ts), engine/gfx.ts"]
  draw -- "the world, every frame" --> stage["The HD stage<br/>scenes/hdView.ts, hdAtlas.ts, hdEffects.ts, hdSheets.ts,<br/>hdWatch.ts, hdModels.ts, shapes.ts,<br/>engine/diorama.ts, stageCamera.ts, stageLists.ts, stageSeen.ts,<br/>stageMaterials.ts, stageLights.ts, stagePasses.ts,<br/>stageGround.ts, stageRise.ts, hills.ts, kept.ts, stageLook.ts,<br/>stageShaders.ts, shaders/,<br/>meadow.ts, toonFx.ts, tallGrass.ts (Three.js)"]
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
  src --> features["features/<br/>parts of the game in folders of their own (timber/, mine/, trail/, growing/, raising/, queen/, descent/),<br/>and the lists they add themselves to"]
  features -. "content, rules, events" .-> game
  features -. "looks" .-> scenes
  features -. "tools" .-> dev
  src --> scenes["scenes/<br/>screens, HUD, controls"]
  scenes --> overlays["overlays/<br/>menus"]
  src --> engine["engine/<br/>assets, drawing, the HD stage's renderer, input, audio"]
  src --> dev["dev/<br/>script language, text map, browser hook,<br/>script catalogue and sync, the editor's previews,<br/>the week bot, the playtest menus"]
  artsrc -. "scripts/tiles.py, scripts/tower.py, scripts/title.py,<br/>scripts/gardenart.py, scripts/treeart.py" .-> assets
  scr["scripts/hitfx.py, markart.py, lockart.py, tower.py, icons.py, gardenart.py, treeart.py, tuftart.py, uiart.py, landart.py, weatherart.py"] -. "draw effect sheets, icons and the UI kit's frames" .-> assets
  syn["scripts/babble.py, whoosh.py, irissfx.py, clink.py, attacksfx.py, landsfx.py, weathersfx.py, trailsfx.py"] -. "build the babble syllables, the dodge and Spray whooshes,<br/>the closing circle's whoop, the shell clink<br/>the monsters' attack sounds, the living ground's, the weather's<br/>and the old spells'" .-> assets
  artsrc -. "scripts/requestart.py, scripts/beachart.py,<br/>scripts/buildings.py, scripts/upgradeart.py, scripts/towertop.py, scripts/workshop.py, scripts/mineart.py,<br/>scripts/raidart.py, scripts/trailart.py, scripts/growthart.py, scripts/raisingart.py, scripts/queenart.py, scripts/descentart.py" .-> assets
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
  assets -. "scripts/appicon.py, the splash from the title logo" .-> apps
  artsrc -. "scripts/appicon.py, the icon" .-> apps
```
