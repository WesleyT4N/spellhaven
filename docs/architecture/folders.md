# Folders

What every file is for, one row a file. A PR that adds, moves or deletes one changes its row.

| Path | What lives there |
| --- | --- |
| `src/main.ts` | Boot, window fitting, the fixed-step loop |
| `src/assetUrls.ts` | Hands every file under `assets/`, loose or in a pack, to the asset registry (browser only) |
| `src/virtual.d.ts` | The type of `virtual:asset-files`, the module `scripts/assetPacks.ts` makes for `assetUrls.ts` |
| `src/flags.ts` | Build flags (`DEV_TOOLS`) |
| `src/must.ts` | `must(value, what)`: says a value the type checker cannot see is there, and throws naming `what` if it is not. The lint bans `!`, so this is how the code makes that claim. `missing(what)` is the throw alone, for code that runs many times a step. See [Strict types and the lint](testing.md#strict-types-and-the-lint) |
| `src/guards.ts` | Type guards for values that come in from outside the code (JSON, storage, the page): `isRecord`, `isList`, `isStrings`, `oneOf` (one of a `const` list), `keysOf` (an object's keys, typed as its keys) and `elementById` (a page element of a given kind). The lint bans `as`, so this is how the code proves a value's type |
| `src/game/world.ts` | The `World` type, `newWorld()` (a plain world) and `newGame()` (the one New game starts, with the story on), `stepWorld()` with the step order, interacting, and exits and the crossing that takes the mage through one (`stepExits`, `stepCrossing`) |
| `src/game/crossing.ts` | How long the way through an exit takes (`crossSteps`, `CROSS_STEPS`) and where the mage is on its stairs meanwhile (`onStairs`) |
| `src/game/here.ts` | The readers every system uses to look at the World: the area the mage is in as it stands now (`areaHere`, and `areaIn` for any area, with the tower's moved furniture laid over it and the beach's tide on its sand; `spellArea`, the same as spells see it, without the props that have burned away), an area's state (`stateIn`, `stateHere`), the actors in his area (`actorsHere`, `findActor`) |
| `src/game/reach.ts` | What the interact key reaches: `reachTarget` and `reachOf`, `REACH`, `REACH_RADIUS` and `REACH_AROUND` (see [Villagers and talk](villagers.md)); and `nearUse`, whether the mage stands by a prop with a given `use`, which the store, the bench and the order book check |
| `src/game/events.ts`, `intent.ts`, `clock.ts`, `rng.ts` | The event list, the `Intent`, the step rate and `gameMinutes` (game minutes since the first midnight), seeded random numbers |
| `src/game/calendar.ts` | The calendar, plain arithmetic with no imports: the hours of a day (`DAY_START`, `EVENING_START` and so on), the week (`dayOfWeek`, `weekOf`), which days bring a defense night (`isDefenseDay`, `daysToDefense`, `nightNumber`, `closesWeek`), the time of day (`phaseOf`) and how a time is written (`clockText`) |
| `src/game/time.ts`, `save.ts` | The clock, going to bed and the change of day; a World to save text and back |
| `src/game/actors.ts`, `mage.ts` | The shared actor shape with HP; the mage |
| `src/game/ground.ts` | Which tile pictures each tile of an area is drawn with (layers, plain-tile variety), the small details scattered on the ground, and which frame of the waves a shore tile shows |
| `src/game/area.ts`, `areas/` | The `Area` type, ground, the tools that lay roads and patches, collision and exits, and a prop's facings (`faces`, `faced`); `areas/town.ts`, `areas/hill.ts`, `areas/forest.ts`, `areas/beach.ts` and `areas/tower.ts` (the square room inside the mage's tower, with its fireplace, windows and furniture, each piece of furniture with its four facings, all sized from `assets/props/facings.json`) are the maps as data, with `areas/workshop.ts` (the tower's middle floor, where the alchemy bench stands once it is raised), `areas/towerTop.ts` (its top floor, where the stormglass stands), `areas/room.ts` (what the tower's rooms share: the floor's size, the walls, the stairs and the hole they come up through, and the makers of furniture) and `areas/index.ts` lists every area |
| `src/game/areaVariants.ts` | `AreaVariants`, which keeps the areas made from a map as the World's state changes it, so the same state gives the same `Area` and asking again costs next to nothing. See [The area as it stands now](areas.md#the-area-as-it-stands-now) |
| `src/game/height.ts`, `areas/shaping.ts` | Ground that is not flat: how high an area's ground stands (`heightAt`) and where it is the face of a ledge (`steepAt`, `steepIn`); `areas/shaping.ts` has the tools a map's hills are made with. See [Hills and ledges](height.md) |
| `src/game/runes.ts`, `spells.ts`, `effects.ts`, `fx.ts` | Rune presses, the combination, fizzles, the grimoire and unlocks; what a cast does; the one effect pipeline; effect-sheet frame maths |
| `src/game/useHint.ts` | What the interact key would do from where the mage stands (talk, pick, read, sleep, shop, brew, take, sow, harvest, lift a piece of furniture, or set down the one in the air), for the touch screen's big button to name |
| `src/game/progress.ts`, `bag.ts`, `gather.ts`, `hotbar.ts` | Gold, XP, unlocks and `grant()`, the level XP makes (`levelOf`, `levelFill`) and the skill points it gives (`skillPoints`); item stacks, what was gathered this trip, and the hotbar's slots; picking gathering spots (`ripe`, `ripeOn`, `stepGather`); the hotbar's rules (which item is in hand and what the action key does with it) |
| `src/game/skills.ts` | The skill tree: learning a skill with points (`learn`, `learnBlock`), and what learned skills change, read by each system through `skillTimes`, `skillMore`, `skillSlots`, `manaCost`, `castTime`, `nextFree`, `sellPrice` and `catchBreath`; see [Levels and the skill tree](skills.md) |
| `src/game/drops.ts` | Drops: what is taken from the world is spilled as pieces that arc out, bounce and settle on the ground, then fly to the mage once he is near and go into the bag (`spill`, `stepDrops`, `dropsIn`, `canPull`, `restSpot`); see [Drops](drops.md) |
| `src/game/flights.ts` | `dropFlights`: the shots and globs in the air are dropped whenever the mage is taken somewhere else (an exit, the morning, the night's call to the square, the script's `area`) |
| `src/game/monsters.ts` | Monster behaviour: the step (`stepMonsters`), which the rest of the code imports from; the parts are in `src/game/monsters/` |
| `src/game/monsters/` | `state.ts` (what is saved of the monsters, the numbers they share, `spawnMonster`, `placeMonsters`, `returnMonsters`, `removeMonsters`), `walking.ts` (getting about, fliers (`flying`), who is in reach), `strikes.ts` (what an attack does: dash, slam, glob, a mender's croak, a caller's howl), `thinking.ts` (the state machine, a function for each state, and how a boss picks its moves) |
| `src/game/hitFeel.ts` | Hit tiers, the hit pause, slow motion and the mage's knockout |
| `src/game/villagers.ts` | Villagers: their routes through the day, friendship, injury and death, and whether the story is leading one (`leading`) |
| `src/game/talk.ts` | What villagers say: the line a villager says when the interact key reaches them (`stepTalk`), their news of the mage (`newsTalk`), and their remark when a spell leaves them Wet or Muddy (`stepRemarks`). Apart from `villagers.ts` because a line can come from the story or a request, and both read the villagers |
| `src/game/memory.ts`, `gossip.ts`, `mischief.ts` | The town's memory: what happened, how often, and which villager knows of it (`remember`, `timesDone`, `recent`, `stepMemory`); villagers walking over to tell each other, calling out at what they see, and asking because of it (`stepGossip`, `exclaim`); magic on the town's own things that nobody asked for, and their mending overnight (`stepMischief`). See [The town's memory and gossip](memory.md) |
| `src/game/requests.ts` | Requests: which are open, taking one, paying out, and what a villager says about theirs |
| `src/game/goals.ts` | What a request asks for: how each kind of goal is counted, when it is met, and what it takes to do it |
| `src/game/stages.ts` | The stage a prop is in, which is which of its looks it shows: `propStage` and `setPropStage` |
| `src/game/tower.ts`, `store.ts`, `alchemy.ts`, `consume.ts`, `upgrades.ts` | `tower.ts` holds `world.tower` and `stepTower`, which carries out what a menu asked for; the store's trades; the bench's repair and brewing; asking to eat or drink, and the quick slots; ordering tower upgrades from Isolde and building them overnight |
| `src/game/furniture.ts` | Moving the furniture of the tower's home and workshop with the floating spell: the layout laid over the room (read through `areaIn` in `here.ts`), the piece in the air (`floating`, `stepFurniture`, `carryIntent`, `letGo`), the room's grid and where a piece may stand (`settle`, `placeRefusal`), the `move` and `tidy` acts, and `roomFault` for a loaded save. See [Moving the furniture](furniture.md) |
| `src/game/garden.ts` | The herb garden: where a plot can be made (`canPlot`), earth and water spells on the ground, sowing, the morning's growth and harvesting (`stepGarden`) |
| `src/game/tide.ts`, `areas/sea.ts` | The beach's tide. `areas/sea.ts` holds the ground side, among the maps so `here.ts` may use it: each sand corner's height above the sea (`seaHeights`, shaped by `carve` and `hollow`), the sea's level by the clock (`tideLevel`), the corners it covers (`covered`, kept dry by Earth pillars, `damsOf`), how many sand heights lie under a level (`tideMark`) and the area with them turned to water (`tideArea`). `tide.ts` steps it (`stepTide`): Earth walls set as sandbanks, banks that come down, walkers and drops moved up out of the sea; and `underTide` and `tideTurns` for Isolde's nets job. See [The tide](tide.md) |
| `src/game/land.ts` | The living ground: fire running through tall grass, ditches and the water in them, what each spell does to the ground (`stepLand`, `light`, `wet`, `landCell`), and what it does to a monster (`balksAt`, `footing`). See [The living ground](land.md) |
| `src/game/areas/floors.ts` | Which floors of the tower are open (`floorOpen`). See [Tower upgrades](tower-upgrades.md) |
| `src/game/weather.ts` | The weather: the day's sky, the stormglass and what is cast into it, and what rain, fog and lightning do (`stepWeather`). See [The weather](weather.md) |
| `src/game/sky.ts` | The weather as other rules read it: `skyHere`, `forecast`, `sightShare`, `marchShare`, `fireShare`, `fireRuns`, `windNow` |
| `src/game/states.ts` | Lasting states a spell leaves on the mage, a monster, a villager or a prop that catches fire (Wet, Burning, Muddy, Baked), the reactions when another element lands on one (`landElement`, `landPropElement`), mud underfoot making a monster Muddy (`mire`, for a frost ward's moat), and their wearing off and Burning's ticks (`stepStates`). See [Lasting states and reactions](states.md) |
| `src/game/lessons.ts` | Learning shapes in the world: the forest's rune stone, its brambles burned off by fire and then read for the Wall shape (`stepLessons`, `stoneReady`, `STONE`). Old Fen's Ring lesson is in `story.ts` (`storyTalk`) |
| `src/game/defense.ts` | The defense night: making, placing and taking back defenses, the way monsters walk to the inn, the evening the villagers shelter, the raid's waves and its boss, and how the night is won and lost. This file is the step, which the scenes and dev tools import from (inside the rules only `world.ts` does; other systems import the part they read); the parts are in `src/game/defense/` |
| `src/game/defense/` | `state.ts` (the night's numbers, what is saved, and readers such as `nightAhead`, `bossActor` and `clockHeld`), `placing.ts` (making, placing and taking back a defense, a barrier rising), `field.ts` (the flow field to the inn, which keeps to the roads, `marchOn`, and `raidWays`, the ways the raid will take), `moat.ts` (earth on a frost ward's ground making a mud moat, `stepMoats`), `night.ts` (the bell, the waves, winning, losing and the morning after) |
| `src/game/script.ts` | Reads the script (`script/script.json`): `lines`, `line` and `maybe` hand out an entry's lines, `scriptIds` lists the entries, `fill` and `withTown` put words into a line's braces |
| `src/game/story.ts` | The story: the guided arrival on day 1, the beat each later day of the first week points at, the town's name and the mage's (`told` fills them into a line), villagers leading the way, and what the screen marks |
| `src/game/data/` | Content tables: `land` (where tall grass grows, and the living ground's numbers), `skies` (the four skies, what the stormglass makes of each mix, and the weather's numbers), `runes`, `skills`, `spells`, `items`, `plants`, `crops`, `monsters`, `villagers`, `requests`, `requestProps` (the props and stages the request tables share), `deeds` (what villagers can remember), `asks` (what they ask because of it), `mischief` (what magic does to the town's things), `recipes`, `repairs`, `upgrades`, `wards`, `waves`, `story` |
| `src/scenes/scene.ts` | The `Scene` interface, and `toTitle`, the way back to the title screen, which `title.ts` hands it at load so the play scene need not import the screen that opens it |
| `src/scenes/title.ts` | The title screen |
| `src/scenes/play.ts` | The play scene: steps the World, answers its events, opens the menus and the cutscenes, and draws the HUD. What plays in the World beside it is `worldLooks.ts`, and showing it on the HD stage is `worldStage.ts` |
| `src/scenes/worldLooks.ts` | `WorldLooks`, everything that plays beside the World and is not saved: effects, toon particles, pickup notes, remarks, monsters' remains, hit feel, the domes, the weather, the features' views and how the mage moves his feet. `onEvents` starts what a step's events call for and `step` moves it all on |
| `src/scenes/worldStage.ts` | `WorldStage`, which puts a frame on the HD stage (`draw`): the ground, everything standing on it, the marks and the effects. Also `drawMap`, the dev build's flat picture of a whole area |
| `src/scenes/playCamera.ts` | Where the camera looks: following the mage (`playCorner`), closer in a room and on the stairs (`playView`), and a cutscene's shots (`filmed`, `fitShots`) |
| `src/scenes/propStage.ts` | How a prop stands on the HD stage: its picture for now (`propSprite`), its shape or model (`propShape`) and the light it gives (`propLights`) |
| `src/scenes/storyPages.ts` | Which story page opens by itself, and what follows it: the arrival, the signs of a raid, a finished room, an old memory, a cutscene |
| `src/scenes/groundView.ts` | The picture kept of the area's ground, and which part of it the camera sees |
| `src/scenes/characterView.ts` | The mage's clips, the villagers, and the one frame and health bar of anything without a sheet |
| `src/scenes/hud.ts` | The HUD over the world: bars, hotbar, runes and buttons |
| `src/scenes/day.ts` | The sky's colour for the hour, which lights the HD stage, and the clock |
| `src/scenes/controls.ts` | Keys and touch to `Intent` |
| `src/scenes/settings.ts` | The player's keys, volumes and resolution, kept in storage |
| `src/scenes/touch.ts` | Where the touch buttons sit and which one a finger is on |
| `src/scenes/hudParts.ts` | The names the HUD's parts say as they are drawn, for the overlap check |
| `src/scenes/hudNews.ts` | `HudNews`: what on the HUD has just changed, for the spell's name, which shows for a moment |
| `src/scenes/spellCard.ts` | The spell being made as one small card: its elements' colours, its shape and its gems |
| `src/scenes/hudRoom.ts` | What of the screen the HUD covers, for the story's arrow to keep clear of |
| `src/scenes/layout.ts` | Where the HUD's bars sit and what a tap or click landed on |
| `src/scenes/shadows.ts` | The sun the HD stage throws its shadows by: its lean, reach and strength for the hour, and which areas are indoors |
| `src/scenes/worldFx.ts` | Events to effects: the fizzle's puff, a mend, eating and drinking, the rune stone's brambles burning, and each feature's own, as toon bursts; `drawFx` draws the effect sheets that are left |
| `src/scenes/particleFx.ts` | `ParticleFx`, every toon effect: starts each spell's particles from the events and the shots in flight, plays a world effect once (`burst`) or keeps a steady one going while the scene asks for it (`hold`), and draws them all on the HD stage |
| `src/scenes/particles.ts` | `Particles`, the particle sim every toon effect shares: emitters, anchors that ride the mage or a shot, colour ramps, how each particle looks at its age, held plays |
| `src/scenes/spellRecipes.ts` | Every named spell's effect as emitters, and `CAST`, the rune circle and staff glow of any cast |
| `src/scenes/spellBuilder.ts` | `recipeFor`, the effect of any spell: a named spell's own recipe, or one built from its parts for a spell cast in another shape |
| `src/scenes/worldRecipes.ts` | The world's toon effects as emitters: `BURSTS`, played once, and `STEADY`, held |
| `src/scenes/propFx.ts` | Which props burn, smoke or drip, by the sprite they show, and where on each |
| `src/scenes/shieldView.ts` | `ShieldView`, the shield over the inn as a dome of toon particles, and the HUD's tab with the stones charged for it |
| `src/scenes/defenseView.ts` | The defenses, their effects, `BarrierView`, the barriers' domes, and the night's panel with the gates the wave comes by and the boss's bar |
| `src/scenes/raidWaysView.ts` | The red arrows on the town's ground that show which way the raid will come, and which gates it comes by (`raidGates`) |
| `src/scenes/notes.ts` | Pickup notes over the mage as what he caught goes into the bag |
| `src/scenes/remarks.ts` | What a villager says over their head, typed out in their babble voice on a small paper box: when a spell soaks or muddies them, when they see the mage do something, and when they pass news on |
| `src/scenes/monsterView.ts` | Monsters, a boss's clip for each move, warning rings, globs and boulders, the pip of the element a monster is weak to, the aim lock's ring |
| `src/scenes/devBoxes.ts` | The dev view of hitboxes, spell areas and reaches |
| `src/scenes/hitFeelView.ts` | Screen kick, flashes, recoil, sparks, damage numbers with the weak and resisted marks, a feature's own blows (the cuts so far in a tree, the chips on a mine rock), and the bursts of the raiders' and bosses' moves |
| `src/scenes/towerView.ts` | The bench's sprite, turned or not, `brewFx`, which holds the bubbles or glint over its cauldron, the home's and the workshop's windows' sky for the hour, and the top floor's windows, with the hills under today's sky |
| `src/scenes/furnitureView.ts` | The floating spell: the room's grid on the floor and the square a floating piece would take, how high the piece hangs, and its key hints |
| `src/scenes/gardenView.ts` | The garden's soil, with Tobin's plots, and its crops |
| `src/scenes/landView.ts` | How the living ground looks: `LandGround`, the ash, flowers, ditches and water on the ground, and `LandView`, the tall grass and the flames on the HD stage |
| `src/scenes/weatherFx.ts` | How the weather looks: `WeatherView`, the rain, fog, lightning and the stormglass's little sky |
| `src/scenes/dropView.ts` | The pieces of a drop on the HD stage: each one its item's icon at twice its size as a small card, hovering while it rests |
| `src/scenes/iris.ts` | The circle that closes on the mage as he walks out of an area and opens on him in the next: `irisRadius`, `irisFull`, `drawIris`, `IRIS_OPEN_STEPS` |
| `src/scenes/easing.ts` | The curves that what moves on the screen by steps goes by: `share`, how far through it is, and `ease` and `easeOut`, how far along that puts it |
| `src/scenes/shots.ts` | The cutscenes' camera: `Rig`, which eases it from one shot to the next, and the shots of each cutscene, line by line |
| `src/scenes/hdView.ts` | `HdView`, the go-between that puts the world on the HD stage: cards, models, lights and the look for the hour; `hdFor`, `nightOf` |
| `src/scenes/hdAtlas.ts` | The two atlases the stage's cards and models wear: `SpriteAtlas`, each sprite file once, and `CardAtlas`, what is drawn by hand; `Shelves`, where the next picture goes on either |
| `src/scenes/hdEffects.ts` | `EffectSheets`, the three sheets of effects on one canvas: the part of the map they cover, what is wiped and what is sent |
| `src/scenes/hdWatch.ts` | `Watched`, the canvas context the scene draws the sheets and cards with: it passes every call on and notes where it lands and how it was drawn |
| `src/scenes/hdSheets.ts` | What keeps the effect sheets from being sent more than they must: `Patches`, the few rectangles of a sheet drawn on, and `Print`, a fingerprint of how it was drawn, which takes a kept canvas too if it says when it is painted on (`repainted`) |
| `src/scenes/hdModels.ts` | The HD stage's models as the game reads them from their files: `modelFor`, which picks a prop's shape by its id, `modelOf` and `hingeOf` |
| `src/scenes/shapes.ts` | The shape each prop sprite takes on the HD stage, read from `assets/props/shapes.json` |
| `src/scenes/sound.ts` | Events to sounds and music |
| `src/scenes/toasts.ts` | Events to lines of text at the top of the screen, wrapped, and kept under the panels up there |
| `src/scenes/answerMark.ts` | The answer to a spell that something waits for, at the mage's feet: what he cast, the right parts lit and the wrong ones struck through |
| `src/scenes/elements.ts` | How each element looks: its rune's icon, its colour, the light it gives and the effect that burns with it |
| `src/scenes/requestView.ts` | Props a request has changed, the fallen tree, the marks over villagers and the board, and `noteMark`, the note a feature hangs over something |
| `src/scenes/questView.ts` | The quest tracker under the clock: `currentQuest`, the one quest it follows, and `QuestTracker`, the moment a quest just done stays on show |
| `src/scenes/requestText.ts` | A request's reward in words, and `talkTag`, the line over the talk box while a villager talks about a request |
| `src/scenes/saving.ts` | The save slot |
| `src/scenes/devSeam.ts` | Where the dev build's Jump to menu plugs into the title screen and its Start again, Jump to and Cheats buttons into the pause menu, the Cheats menu's auto dash switch, which `controls.ts` reads, the dev overlay's text, and `beforeStep`, told each step's intent for the recorder; empty in the player build |
| `src/scenes/menus.ts` | Which key opens and shuts which menu |
| `src/scenes/scrollList.ts` | A list longer than its box, for the store: which rows show, and how the keys, the wheel and a finger move them |
| `src/scenes/menu.ts` | What menus share: the wash, a column of buttons, list moves, closing on a tap outside, the close hint, the keycap at a button's corner |
| `src/scenes/menuFeel.ts` | How a menu's highlight pops and dips |
| `src/scenes/ui.ts` | Parchment drawing helpers, `uiFont`, the UI's font for a size fitted to the screen's pixels (`setTextPixels`), and the bigger touch text: `textScale`, `lineH`, `fitWrap`, `fitSize` |
| `src/scenes/storyView.ts` | The story's markers and the arrow at the screen's edge, and `objectiveText`, a goal and its how-to line in their keyboard or touch form |
| `src/scenes/overlays/overlay.ts` | The stack |
| `src/scenes/overlays/pause.ts` | The pause menu |
| `src/scenes/overlays/options.ts` | The options menu: volumes, resolution and keys |
| `src/scenes/overlays/bag.ts` | The bag screen |
| `src/scenes/overlays/grimoire.ts` | A book of two pages: the spells found so far, and the skill tree |
| `src/scenes/overlays/talk.ts` | The talk box, and how anyone's words are written in it, in a cutscene too |
| `src/scenes/overlays/board.ts` | The request board: the notes as a list, and the one picked beside it |
| `src/scenes/overlays/requests.ts` | The quest log |
| `src/scenes/overlays/requestDetail.ts` | One request as the board and the quest log both show it: who asks, the days left, the note, the ways to do it as icons (`questWays`), progress and reward |
| `src/scenes/overlays/store.ts` | The store's buy and sell screen |
| `src/scenes/overlays/bench.ts` | The alchemy bench's screen |
| `src/scenes/overlays/orders.ts` | Isolde's order book, for the tower upgrades |
| `src/scenes/overlays/sleep.ts` | The question at the bed: sleep, or rest until 6 PM on a defense day |
| `src/scenes/overlays/daySummary.ts` | The page between two days |
| `src/scenes/overlays/craft.ts` | The Craft tab of the bag screen |
| `src/scenes/overlays/wrap.ts` | Word wrap for the menus |
| `src/scenes/overlays/naming.ts` | The naming screens: the mage's, as a new game begins, and the town's |
| `src/scenes/overlays/weekSummary.ts` | The page at the end of a week |
| `src/scenes/overlays/cutscene.ts` | The cutscenes: a shot of the camera for each line, the line in the talk box's frame, and who is seen there. The story's pages and the signs of a defense night. `MemoryOverlay` is the same with someone who is only a memory, whose lines type out in their own voice |
| `src/scenes/overlays/vision.ts` | A look in on somewhere else while the mage is far away: a stand-in World in a play scene of its own, with a cutscene in it. See [A look in on somewhere else](scenes.md#a-look-in-on-somewhere-else) |
| `src/engine/assets.ts` | The registry, the inked copies of sprites, the model files, read at boot: `loadModels`, `assetModel`, and `assetBytes`, a file's bytes, out of its pack or a data URL decoded without a fetch |
| `src/engine/heldDraw.ts` | `HeldCanvas`, a canvas painted only when its picture changes, see [Loop and screen](loop.md) |
| `src/engine/modelFile.ts` | The layout of a model file, a glTF binary: `writeModel` and `readModel`, pure |
| `src/engine/ink.ts` | The outline itself, on plain pixels, pure, and `stripOutline`, which takes a drawn outline off |
| `src/engine/gfx.ts` | Screen size, sprite, sheet-cell and 9-slice drawing |
| `src/engine/diorama.ts` | `Diorama`, the HD stage's renderer, built on Three.js, see [The HD stage](hd-stage.md) |
| `src/engine/stageCamera.ts` | `StageCamera`: where the stage's camera stands, where a point of the map lands on the screen and back, and which part of the map a frame can show |
| `src/engine/stageLists.ts` | The stage's space (the camera's angle, the stretch) and the lists of corners sent to the graphics card: `Batch`, `QuadList` and `GlowList`, filled each frame, and `StillList`, filled once |
| `src/engine/stageSeen.ts` | Which quads of what is kept on the graphics card a frame can show: `SeenQuads`, and `ReadyPart`, the part of the map something was last made ready for |
| `src/engine/stageMaterials.ts` | A material for each of the stage's passes, the uniforms they share, and the noise picture |
| `src/engine/stageGround.ts` | `StageGround`: the picture of the ground, where its water is, and the grass planted on it |
| `src/engine/stageRise.ts` | `StageRise`: the hills of the area shown, for everything the stage puts on them, and the meshes of the last few areas |
| `src/engine/hills.ts` | `Hills`: one area's hills and ledges as a mesh, which squares of it a frame draws, and the shade they throw on the ground |
| `src/engine/kept.ts` | `Kept`: what the stage made for the last few areas, kept for coming back |
| `src/engine/stageLook.ts` | What a scene tells the stage about a frame's light and finish, as types: `DioramaLight`, `DioramaLook` |
| `src/engine/stageLights.ts` | `StageLights`: the sky, the sun or moon and the lamps, set afresh each frame |
| `src/engine/stagePasses.ts` | `StagePasses`: the passes that fill a whole picture, from the blur of the shadows to the finished picture on the screen |
| `src/engine/stageShaders.ts`, `src/engine/shaders/` | The HD stage's shaders: the list of them and the rules they keep to, and a file for each part of the picture: `common.ts` (what they share, how the light adds up), `ground.ts`, `standing.ts` (cards, models, what floats), `shadows.ts`, `meadow.ts`, `finish.ts` (the passes that fill a picture) |
| `src/engine/meadow.ts` | Where the lawns' grass stands, read off the picture of the ground, pure |
| `src/engine/toonFx.ts` | `ToonFx`, the toon effects' particles as small inked 3D shapes on the stage, see [Spell effects](spells.md#spell-effects) |
| `src/engine/tallGrass.ts` | `TallGrass`, tall grass on the stage as instanced blades: swaying, parted by feet, laid over by a breeze, burned from the tip down; only the tufts in view are sent |
| `src/engine/keyboardRoom.ts` | The size the game keeps while a phone's own keyboard is open, and how much of the screen is in sight then, see [Loop and screen](loop.md) |
| `src/engine/input.ts` | Keys, the touch stick, taps, and the text field a naming screen types into |
| `src/engine/audio.ts` | Sound, music and ambience playback |
| `src/engine/storage.ts` | Text kept between visits |
| `src/dev/` | Tools for checking the game |
| `src/features/kinds.ts` | What a feature hands to the game, as types: `FeatureContent`, `FeatureRules`, `FeatureLook`, `FeatureView`, `FeatureTools`. See [Features](features.md) |
| `src/features/content.ts`, `src/features/rules.ts`, `src/features/events.ts`, `src/features/looks.ts`, `src/features/views.ts`, `src/features/tools.ts` | The lists every feature adds itself to, and what the shared files read from them |
| `src/features/timber/rules/` | The rules of wood cutting: `src/features/timber/rules/tables.ts` (the trees, `treeRow`), `src/features/timber/rules/timber.ts` (which areas' trees can be cut, the cuts a wind spell makes, felling a tree for wood and the stump growing back: `cuttable`, `cutsIn`, `felled`, `standsOn`) and `src/features/timber/rules/events.ts`. See [Wood cutting](wood-cutting.md) |
| `src/features/timber/look/look.ts`, `src/features/timber/look/view.ts`, `src/features/timber/dev.ts` | Its effects, sounds and blows; a tree's cuts, shake, fall and stump; its snapshot, and how the week's bot gets its wood |
| `src/features/mine/rules/` | The mine's rules: `src/features/mine/rules/mine.ts` (`world.mine`, coming onto a floor with `enterFloor`, `nextFloor` and `wayIn`, earth spells chipping and breaking rocks and a floor being cleared in `stepMine`), `src/features/mine/rules/floor.ts` (a floor laid out from a seed, `mineFloor`, and as it stands, `mineHere`), `src/features/mine/rules/rooms.ts` (the room pieces), `src/features/mine/rules/mountain.ts` (the mountainside north of town, with the mine's mouth and its lift), `src/features/mine/rules/tables.ts` (the rocks, the depth bands, its monsters and items) and `src/features/mine/rules/events.ts`. See [The mine](mine.md) |
| `src/features/mine/content.ts`, `src/features/mine/look.ts`, `src/features/mine/dev.ts` | What the mine adds to the game's tables; its effects, sounds, music and blows; its script command, snapshots and map marks |
| `src/features/trail/rules/` | The rules of the last mage's trail: `src/features/trail/rules/tables.ts` (her old spells, `ECHOES`), `src/features/trail/rules/echoes.ts` (how they stand on the maps), `src/features/trail/rules/trail.ts` (the step, and `matchOf`, how close a cast came) and `src/features/trail/rules/events.ts`. See [The last mage's trail](trail.md) |
| `src/features/trail/content.ts`, `src/features/trail/look/look.ts`, `src/features/trail/look/view.ts`, `src/features/trail/dev.ts` | What the trail stands on the maps; its effects and sounds; what it shows from frame to frame, the answer to a wrong spell and her scenes; its snapshots |
| `src/features/growing/rules/` | The rules of the growing town: `src/features/growing/rules/tables.ts` (the homes, the travellers, what each building gives, the hill's wild patches, the tower's looks), `src/features/growing/rules/levels.ts` (the town's XP and levels, and the buildings they pay for), `src/features/growing/rules/town.ts` (`world.town` and its step), `src/features/growing/rules/grown.ts` (the town and the hill in each state), `src/features/growing/rules/boons.ts` (what awake buildings do to the mage's numbers) and `src/features/growing/rules/events.ts`. See [The growing town](growing-town.md) |
| `src/features/growing/content.ts`, `src/features/growing/look/look.ts`, `src/features/growing/look/view.ts`, `src/features/growing/look/homes.ts`, `src/features/growing/look/travellers.ts`, `src/features/growing/look/level.ts` | What it adds to the game's tables; its effects, sounds and toasts; walls rising, roofs landing, the marks and the awake buildings; the list of homes and the choice between the travellers; the town's level as the screens show it |
| `src/features/growing/dev/tools.ts`, `src/features/growing/dev/script.ts`, `src/features/growing/dev/errands.ts` | Its script commands and snapshots, its lines for the script editor, and what the week's bot does about it |
| `src/features/raising/rules/` | The rules of raising the tower: `src/features/raising/rules/tables.ts` (what each floor takes, the rune stones and what each asks for), `src/features/raising/rules/raise.ts` (`world.floors` and its step), `src/features/raising/rules/reading.ts` (the next floor, which stones are awake and lit), `src/features/raising/rules/needs.ts` (what the next floor takes against what the mage has), `src/features/raising/rules/stands.ts` (the stones and the plans on the hill, and the ruined room) and `src/features/raising/rules/events.ts`. See [Raising the tower](raising-the-tower.md) |
| `src/features/raising/content.ts`, `src/features/raising/look/look.ts`, `src/features/raising/look/view.ts`, `src/features/raising/look/plans.ts`, `src/features/raising/dev/tools.ts` | What it adds to the game's tables; its effects, sounds and toasts; the tower rising, the camera's look up at it, the stones' light and marks, the light on the spire and its beam at night; the plans' screen; its script commands, snapshots, script entries and what the week's bot does about it |
| `src/features/queen/rules/` | The rules of the duel with the mage queen: `src/features/queen/rules/tables.ts` (her row, the stages, her spells' numbers), `src/features/queen/rules/hall.ts` (her hall, with its door open and shut), `src/features/queen/rules/duel.ts` (`world.duel` and its step), `src/features/queen/rules/spells.ts` (her spells once they have left her), `src/features/queen/rules/reading.ts` (how the duel stands, for the game's tables) and `src/features/queen/rules/events.ts`. See [The duel with the mage queen](the-duel.md) |
| `src/features/queen/content.ts`, `src/features/queen/look/look.ts`, `src/features/queen/look/view.ts`, `src/features/queen/dev/tools.ts`, `src/features/queen/dev/player.ts` | What it adds to the game's tables; its effects, sounds and music; her stones, the wave, the spikes and the whirlwinds, the camera's lean, her health and her speech; its script commands, snapshot and script entry; and `Duelist`, a player made of code for the tests |
| `src/features/descent/rules/` | The rules of the way down to the mage queen: `src/features/descent/rules/tables.ts` (where the seal lies, how long the dust takes to settle), `src/features/descent/rules/stair.ts` (the seal and the old stair on the mine's floor and the mountain), `src/features/descent/rules/descent.ts` (its step: the light, and opening the seal), `src/features/descent/rules/reading.ts` (`world.descent`, and whether the light is on the seal) and `src/features/descent/rules/events.ts`. See [The way down to the mage queen](the-way-down.md) |
| `src/features/descent/content.ts`, `src/features/descent/look/look.ts`, `src/features/descent/look/view.ts`, `src/features/descent/dev/tools.ts` | What it adds to the game's tables; its effects, sounds and toasts; the light on the seal and out of the stair, and the marker over the lift; its script command, snapshot and script entries |
| `src/features/siege/rules/` | The rules of the night the queen attacks: `src/features/siege/rules/tables.ts` (its numbers), `src/features/siege/rules/siege.ts` (its step), `src/features/siege/rules/reading.ts` (`world.siege`, and whether it is on) and `src/features/siege/rules/events.ts`. See [The night the queen attacks](the-last-attack.md) |
| `src/features/siege/content.ts`, `src/features/siege/look/look.ts`, `src/features/siege/look/view.ts`, `src/features/siege/look/visions.ts`, `src/features/siege/dev/tools.ts` | What it adds to the game's tables; its effects, sounds and toasts; the thuds below, the shield and the marker the morning after; the two looks in on the town; its script command, snapshots and script entries |
| `src/features/supper/rules/` | The rules of supper in the square: `src/features/supper/rules/tables.ts` (its hours, places and talks), `src/features/supper/rules/supper.ts` (its step), `src/features/supper/rules/stands.ts` (the table and the lanterns), `src/features/supper/rules/talk.ts` (what is said), `src/features/supper/rules/reading.ts` (`world.supper`, and which days have one) and `src/features/supper/rules/events.ts`. See [Supper in the square](the-supper.md) |
| `src/features/supper/content.ts`, `src/features/supper/look/look.ts`, `src/features/supper/look/view.ts`, `src/features/supper/look/ending.ts`, `src/features/supper/dev/tools.ts` | What it adds to the game's tables; its effects, sounds and toasts; the marks, the lights and the scene at the table; the last page of the story; its script command, snapshots and script entries |
| `src/features/primer/rules/` | The rules of the casting lessons: `src/features/primer/rules/tables.ts` (the boulder and Old Fen's targets, where they stand and how they look), `src/features/primer/rules/primer.ts` (its step: the boulder cracking, the targets going down and springing up, a shape just learned), `src/features/primer/rules/coach.ts` (`nextPress`, the button to press next), `src/features/primer/rules/stands.ts` (what stands in the town), `src/features/primer/rules/reading.ts` (`world.primer`, and whether the boulder and the targets are out) and `src/features/primer/rules/events.ts`. See [Learning to cast](lessons.md) |
| `src/features/primer/content.ts`, `src/features/primer/look/look.ts`, `src/features/primer/look/view.ts`, `src/features/primer/dev/tools.ts` | What it stands on the map; its effects and sounds; the shapes over the targets and the marker over the button to press next; its script commands and snapshots |
| `src/dev/commands.ts` | What a command of the script language is, for `script.ts` and the features' own commands |
| `src/dev/scriptEntry.ts` | What a row of the script's catalogue is, for `scriptCatalogue.ts` and the features' own entries |
| `src/dev/script.ts` | The script language |
| `src/dev/ascii.ts` | The world as text |
| `src/dev/hook.ts` | `window.spellhaven` in the dev build |
| `src/dev/scriptCatalogue.ts` | What every entry of the game's script is, `checkScript`, and `storySpeaker`, who says each story speech |
| `src/dev/scriptSync.ts` | Carrying the script to the script editor page and back, pure |
| `src/dev/scriptPreview.ts` | The script editor page's pictures of the game, built into the page only |
| `src/dev/bot.ts` | `Bot`, the week bot: a player made only of intents. What it does with its hands, its spells and in a fight |
| `src/dev/walker.ts` | `Walker`, what the bot is built on: a step of the World at a time, its counts, and finding its way through an area and from one to the next |
| `src/dev/week.ts` | `playWeek`, the first week as the bot plays it, with the tower upgrades it orders, and its report |
| `src/dev/hudCheck.ts` | The overlap check: every two parts of the HUD that paint the same pixels, and what runs off the screen |
| `src/dev/jumps.ts` | The Jump to menu's starting points, made by playing the week with the bot |
| `src/dev/snapshots.ts` | The snapshots a preview page can open in: `RECIPES`, each a jump point and a dev script run on it |
| `src/dev/topics.ts` | The parts of the game the Jump to menu is sorted by, the newest first, and the pages of `docs/architecture/` each stands for |
| `src/dev/moments.ts` | Moments: the game being played kept under a name, the list a page keeps, and the code a moment travels as, pure |
| `src/dev/momentBox.ts` | The page's text box a code is copied from and pasted into |
| `src/dev/codes.ts` | A text packed as one line to copy, gzip in base64 |
| `src/dev/recording.ts` | Recordings of play: `Recorder`, `Flight`, `Film`, `replay`, pure |
| `src/dev/replays.ts` | Keeps each game's last minutes, and opens and copies them |
| `src/dev/replayScene.ts` | The scene a recording is watched in |
| `src/dev/build.ts` | The commit the build was made from |
| `src/dev/debugText.ts` | The dev overlay's text |
| `src/dev/devMenus.ts` | The dev build's Jump to and Cheats menus and Start again, and `openingWorld`, the snapshot a page opens in |
| `src/dev/lab/` | The asset lab, dev build only |
| `src/dev/lab/catalogue.ts` | What it lists and how tweaks are written back, pure |
| `src/dev/lab/lab.ts` | The lab scene's settings and its two side panels |
| `src/dev/lab/testGround.ts` | `TestGround`, the game played on the Test ground tab: its play scene, the queued presses of a picked spell, slow motion, the list of events |
| `src/dev/lab/tweaks.ts` | `Tweaks`, the JSON files being edited: a value set, what changed since the file was opened, undo, writing it back |
| `src/dev/lab/reach.ts` | `SpellReach`: the numbers behind how far each spell reaches, changed in place, told as text and put back, pure |
| `src/dev/lab/reachForm.ts` | The Spell reach part of the test ground's panel: the sliders, and on a small screen the spell to pick |
| `src/dev/lab/settingsForm.ts` | The form of inputs for the picked entry's fields |
| `src/dev/lab/stage.ts` | What it draws between the panels: a sprite or a folder, a clip, an effect, a model file |
| `src/dev/lab/playground.ts` | The test ground's World and targets, a spell's presses, controls merged for slow motion, pure |
| `src/dev/lab/dom.ts` | Panel elements |
| `src/dev/lab/index.ts` | Opening, closing, `window.spellhavenLab` |
| `script/` | `script.json`, every line of text the player reads, one entry per id; `editor/index.html`, the script editor page; `editor/backdrop-town.png` and `backdrop-tower.png`, the still pictures its previews stand on (editor resources, not game assets). See [The script](script.md) |
| `assets/` | Art, UI kit, fonts, sounds and music as real files, and the HD stage's models as glTF files in `assets/models/`. Nothing is written into the code. Detail in [ASSETS.md](../ASSETS.md) |
| `art-src/` | Source art that is processed into `assets/` and not shipped (the tileset previews, and `requests/`, the PixelLab images the cabbages, cat, fallen tree and Isolde's nets are built from, and `tower/`, the tower room's tiles, the PixelLab fireplace, fire and rug, the four views of the furniture in `tower/facing/` (the armchair, plant, tea table, bed, bookshelf and bench facing south, east, north and west, PixelLab objects drawn from a high three-quarter camera), and the eating clip's rows, and `workshop/`, the PixelLab images of the workshop's furniture, and `defenses/`, the frost crystal, and `beach/`, the PixelLab images of the beach's props and gathering spots and of the Shell Crab and its animations, and `garden/`, the young redcaps and Tobin's turnips, and `trees/`, the PixelLab shake and fall animations of the oak and the pine, and `buildings/`, the PixelLab map objects the buildings, the stall, the request board, the well, the barrel, the hay bale, the lamp post, the signpost, Wick's lantern, the hearth and the forge are cut from, and `signs/`, the PixelLab map object of the building signs' post and blank board, and `upgrades/`, the PixelLab images of the tower upgrades and the order book, and `appicon/`, the PixelLab mage on the apps' icon, and `marks/`, the PixelLab stills of the two "!" marks (a monster noticing, a villager's request), and `fonts/`, the four Jersey fonts and their licence, which `scripts/uiart.py` cuts to the letters the game shows, and `models/`, the source of the HD stage's models: `models.ts`, the code that shapes each model and fits it to its sprite, with `growth.ts` for the growing town, `hall.ts` for the queen's hall and `mountain.ts` for the mountain and the mine's mouth, which `scripts/models.ts` runs to write `assets/models/`) |
| `scripts/artifact.mjs` | Packs a build as an artifact page |
| `scripts/assetPacks.ts` | Puts a build's pictures onto four big ones and its short sounds into one file, a Vite plugin, see [Assets](assets.md) |
| `scripts/serve.ts` | Serves a built page's folder over http on this machine, for `drive`, `perf` and the browser tests |
| `scripts/tiles.py` | Builds the terrain atlases, their cut-out copies, the plain-tile strips, the shore sheet and its waves, the mine's rock-wall sheet, the paving stones and the ground details |
| `scripts/title.py` | Trims the title logo from `art-src/title/`, closes its outline, and builds its shine and the sparkle sheets |
| `scripts/hitfx.py` | Draws the warning rings, the boss's among them, and the glob's shadow |
| `scripts/babble.py` | Builds the villagers' babble syllables from sine waves |
| `scripts/whoosh.py` | Builds the dodge's and a Spray's whooshes from shaped noise |
| `scripts/irissfx.py` | Builds `iris-close`, the falling whoop of the circle closing on the mage as he walks out of an area, from a sliding sine, its octave and a breath of noise |
| `scripts/clink.py` | Builds the knock of a hit on the Shell Crab's shell from a click of noise and four ringing partials |
| `scripts/attacksfx.py` | Builds the forest monsters' attack sounds |
| `scripts/landsfx.py` | Builds the living ground's six sounds and the loop of a grass fire from noise and grains |
| `scripts/weathersfx.py` | Builds the weather's four loops and five sounds from noise and tones |
| `scripts/trailsfx.py` | Builds the three sounds of the last mage's old spells from sine partials |
| `scripts/mineart.py` | `npm run mineart`: cuts the mine's rocks and their cracked looks, the hole, the ladder, the lift and the mine's mouth, the Rubble Mite's and the Drip Slime's strips, and the Stone and Crystal icons, from the PixelLab images in `art-src/mine/` |
| `scripts/trailart.py` | `npm run trailart`: cuts the last mage's two clips out of the PixelLab sheets in `art-src/trail/` and makes them pale |
| `scripts/growthart.py` | `npm run growthart`: repaints the finished buildings into the huts, the stone houses, their walls and the tower's lower looks, draws the bathhouse, the gate, the pool and what grows wild on the hill, and copies the two travellers from `art-src/growth/` |
| `scripts/raisingart.py` | `npm run raisingart`: paints the ruined tower room from the whole one, and draws the sky through its hole, the four rune stones asleep, awake and lit, the plans and the boss heart's icon |
| `scripts/queenart.py` | `npm run queenart`: cuts the mage queen's strips, her still, her four stones and what stands in her hall from the PixelLab pictures in `art-src/queen/`, and makes her death out of her own picture |
| `scripts/supperart.py` | `npm run supperart`: cuts the supper table and the villagers' eating strips from the PixelLab pictures in `art-src/supper/`, and fills in the table's planks |
| `scripts/primerart.py` | `npm run primerart`: cuts the boulder and Old Fen's targets, each whole and hit, from the PixelLab pictures in `art-src/primer/`, and takes away the grass they were drawn on |
| `scripts/descentart.py` | `npm run descentart`: cuts the old stair down to the mage queen from the PixelLab picture in `art-src/descent/`, and draws the last mage's chalk marks in her hall |
| `scripts/raidart.py` | `npm run raidart`: cuts the Dusk Moth's, the Bark Ram's, the Balm Toad's, the Briar Mother's and the Slag Golem's strips and stills from the PixelLab pictures in `art-src/raid/`, and draws the weak and resisted marks, the gate arrows, the boss's skull and the element pips into the UI kit |
| `scripts/lockart.py` | Draws the aim lock's ring and touch button |
| `scripts/touchart.py` | Draws the round buttons of the touch screen's bottom right |
| `scripts/signs.py` | Draws the building signs from `art-src/signs/blank.png` |
| `scripts/buildings.py` | Cuts the buildings, the stall, the request board, the well, the barrel, the hay bale, the lamp post, the signpost, Wick's lantern, the hearth and the forge from the PixelLab map objects in `art-src/buildings/`: clears the paving slab each building stands on, trims, mends the smithy, fills the stall's inside, paints the flame out of the lit hearth and makes its cold look, empties the forge's firebox for its hot look and makes its banked look by recolouring the coals (the fires themselves are toon effects), makes the lantern's dark and lit looks by recolouring its candle and glass, and prints each sprite's size and wall centre and half width for the area files |
| `scripts/requestart.py` | Builds the looks of the cabbages and copies the cat, the fallen tree and Isolde's nets (dry and tangled) from `art-src/requests/`, and draws five item icons and the requests menu button |
| `scripts/tower.py` | Builds the square tower room's picture, its window at four times of day, the fireplace and the rug from `art-src/tower/`, each piece of furniture facing south, east, north and west, cut from `art-src/tower/facing/`, the rug and doormat turned, and `assets/props/facings.json` with their sizes, the unmended bench from the mended one in each of its four views |
| `scripts/icons.py` | Draws the store's item icons and the spell card's gems into the UI kit |
| `scripts/audio.py` | Builds `assets/audio/` from generated source audio: sound effects, music loops and ambience loops |
| `scripts/appicon.py` | Builds the app icons, the mage in front of a moon it draws, from `art-src/appicon/`, and the Android splash pictures from the title logo |
| `scripts/sim.ts` | Play the rules from a terminal |
| `scripts/same.ts` | `npm run same`: plays the same games on this checkout and on another version, step for step |
| `scripts/replay.ts` | `npm run replay`: plays a recording's code from a terminal |
| `scripts/drive.ts` | Drive the built game in a headless browser |
| `scripts/explain.ts` | `npm run explain`: films the [explainer videos](explainers.md) from the built game, and says which may be out of date |
| `scripts/explain/section.ts` | What a video is made of: a section, its scenes, the pictures of other pages it shows, the narration's lines and words |
| `scripts/explain/cuts.ts` | The usual scene, written short: cuts, each with its place, keys and camera, and the helpers scenes share |
| `scripts/explain/duel.ts` | The mage queen's fight, played ahead of time for the scenes that show it |
| `scripts/explain/screens.ts` | Takes a scene's pictures of the asset lab, the script editor and picture files |
| `scripts/editorStore.ts` | A stand-in for the script editor's shared store, for opening the built page outside claude.ai (the editor's browser test and the videos) |
| `scripts/explain/sections/index.ts` | The list of videos |
| In `scripts/explain/`: `sections/overview.ts`, `sections/loop-world-step.ts`, `sections/scenes-input.ts`, `sections/gameplay.ts`, `sections/world-time.ts`, `sections/mage-spells.ts`, `sections/villagers-requests.ts`, `sections/store-alchemy.ts`, `sections/monsters-night.ts`, `sections/story-week.ts`, `sections/the-mine.ts`, `sections/last-mages-trail.ts`, `sections/towns-memory.ts`, `sections/growing-town.ts`, `sections/weather.ts`, `sections/raising-tower.ts`, `sections/way-down.ts`, `sections/mage-queen.ts`, `sections/night-she-attacks.ts`, `sections/supper.ts`, `sections/assets.ts`, `sections/the-script.ts`, `sections/build-testing.ts`, `sections/stand-ins.ts` | The scenes, a file for each section of the shareable doc, named as `npm run explain` lists them |
| `scripts/explain/shot.ts` | One scene being filmed: its clock, the camera over the game's picture, and the labels, rings, keys and arrows drawn on it |
| `scripts/explain/page.ts` | The part of the film script that runs inside the game's page |
| `scripts/explain/voice/` | The recorded narration's words and when each is said (the recordings are not in the repo) |
| `scripts/explain/filmed.json` | What the docs pages said when each video was filmed, as a short print of each |
| `scripts/perf.ts` | Measure frame time, canvas calls, allocations and load time of the built game in a headless browser |
| `scripts/models.ts` | Writes the HD stage's models from `art-src/models/` into glTF files in `assets/models/`, and reads them back in Node for tests |
| `scripts/gltf-validator.d.ts` | Types for the glTF validator the model test runs |
| `scripts/devOnly.ts` | A Vite plugin that keeps the dev tools out of the player build, and fails a player build that holds any |
| `scripts/labSave.ts` | The dev server's endpoint that writes a tweaked JSON asset to disk |
| `scripts/menubuttons.py` | Builds the small menu buttons of the keyboard HUD |
| `scripts/mage.py` | Builds the mage's sheets with the staff in hand from the frames in `art-src/mage/clips/`, facing west mirrored from facing east |
| `scripts/carry.py` | Builds the mage's carry and levitate sprites from the PixelLab sources |
| `scripts/villagers.py` | `npm run villagers`: builds the villagers' standing and walking sheets from `art-src/villagers/`, with the standing frame's head in every step |
| `scripts/steady.py` | Used by the scripts that build characters: finds a face in a frame and puts the standing frame's there (on the mage's front diagonals, the one drawn again in `art-src/mage/face-south-east.png`), and makes the mage larger without touching his eyes or staff |
| `scripts/defenseart.py` | Builds the defenses' sprites and their icons from `art-src/defenses/` |
| `scripts/upgradeart.py` | Builds the tower upgrades' sprites and the order book from `art-src/upgrades/`, leaving out the stew pot's fire and the smoke over its chimney, which are toon effects |
| `scripts/storyart.py` | Draws the story's marker and edge arrow |
| `scripts/markart.py` | Builds the two "!" marks, the monster's notice sheet and the request note, from the PixelLab stills in `art-src/marks/` |
| `scripts/uiart.py` | Draws the UI kit's frames, the wooden windows, insets, buttons and item slots, writes their entries in `kit.json`, and cuts the four Jersey fonts from `art-src/fonts/` |
| `scripts/beachart.py` | Trims the beach's props and gathering spots from `art-src/beach/`, makes their picked looks, draws the seashell's icon, cuts the Shell Crab's strips and draws the stars that circle it while it is open |
| `scripts/gardenart.py` | Draws the soil sheets of the garden plots and of Tobin's (a cell for each way a plot's neighbours join it) and the seed icons, and copies each seed's sown mound, the young redcaps and Tobin's turnips from `art-src/garden/` |
| `scripts/landart.py` | Draws the living ground's sheet: ditches, running water, ash, embers, straw, flowers and the shoots along a wet ditch |
| `scripts/weatherart.py` | Draws the stormglass |
| `scripts/towertop.py` | Draws the tower's top floor as one picture, what its windows show at each hour and under each sky, and the rain on their panes, and trims its furniture, the stairs and the weather vane from `art-src/tower-top/` |
| `scripts/workshop.py` | `npm run workshop`: draws the tower's workshop as one picture, and trims its jars, worktable, stove and crates from `art-src/workshop/` |
| `scripts/treeart.py` | Builds the pictures of each tree's trunk with cuts in it and its stump in `assets/props/trees/`, from its prop and `art-src/trees/`, and draws the Wood icon |
| `scripts/tuftart.py` | Draws the grass tufts of the HD stage's lawns |
| `scripts/scriptsync.ts` | Checks and lists the script, and carries it to the script editor page and back |
| `scripts/editorshots.ts` | Takes the script editor's backdrops from the dev build |
| `scripts/week.ts` | Plays the first week with the bot and prints its report |
| `electron/` | `main.cjs`, the Windows app's shell: one Electron window around the native build (`dist-native/`). See [Releases and the apps](releases.md) |
| `android/`, `capacitor.config.json` | The Android app: a Capacitor project that wraps the native build, with its launcher icons and splash pictures. See [Releases and the apps](releases.md) |
| `build/` | `icon.ico`, the Windows app's icon, made by `scripts/appicon.py` (electron-builder's resources folder; not the output of any build) |
| `tests/` | Node tests for `src/game/` (the story and the script among them) and for the sound choices in `src/scenes/sound.ts`, the menu highlight's motion, the asset lab's catalogue, the touch buttons' layout, the ground shadows' light, the part of the ground picture a camera copies, the grass planted on the lawns, the ink outline, the shape every prop sprite takes on the HD stage, the model files, the circle that closes on the mage between areas, the tower upgrades and their order screen, the quest tracker and the quest log, property tests, the import rules between folders, the whole first week played by the bot, the Jump to menu's points and the cheats, the snapshots and moments, and three browser tests (the dev build, the asset lab and the script editor page), run with tsx; `run.ts` is the runner `npm test` starts; `helpers/` holds code the tests share (`json.ts`, the typed JSON readers, `depth.ts`, how many random games the tests play, and `window.d.ts`, the dev hooks' types on `window`), which `run.ts` does not run |

Import rules: `src/game/` imports only from `src/game/`, the lists of `src/features/` that are rules (`content.ts`, `rules.ts`, `events.ts`), `src/must.ts`, JSON under `assets/` and the JSON under `script/`. `src/must.ts` and `src/guards.ts` import nothing. `src/engine/` never imports from `game/` or `scenes/`; `engine/ink.ts` imports nothing and runs in Node; `engine/diorama.ts` and the files it is made of (`stageCamera.ts`, `stageLists.ts`, `stageSeen.ts`, `stageMaterials.ts`, `stageGround.ts`, `toonFx.ts`) import only `three`, `src/must.ts`, `src/guards.ts` and the stage's other files in `engine/`, and `engine/modelFile.ts` only `src/must.ts` and `src/guards.ts`. `scenes/shapes.ts` and `scenes/hdModels.ts` load in Node too: there `scripts/models.ts` reads the model files from disk (`loadBakedModels`), so `tests/shapes.ts` can check every model. `art-src/models/models.ts` is not part of the game: only `scripts/models.ts` and the tests import it. Scenes may import from both, and from `src/features/events.ts` and `looks.ts`. Inside a feature's folder the same layers hold, and nothing outside it imports from it but those lists (see [Features](features.md)). Inside `src/game/`, only `save.ts` imports `world.ts` for more than its types: the readers every system needs are in `here.ts` and `reach.ts`, so the systems `stepWorld` calls never import it back. The defense night's step, `defense.ts`, is imported in the rules by `world.ts` alone: a system that reads the night imports the part of `defense/` it needs (mostly `state.ts`), since `defense.ts` reaches the villagers, the monsters and the clock through `night.ts`. The bottom of the rules, `bag.ts` (the item stacks), `here.ts`, `clock.ts` and `calendar.ts`, import only the maps and tables, so any system can use them without closing a loop. No files under `src/` import each other in a loop. `tests/layers.ts` checks these rules from the import lines, and finds any loop by itself. `scenes/sound.ts` and `engine/audio.ts` load in Node, where nothing plays. `src/dev/script.ts`, `ascii.ts`, `scriptCatalogue.ts`, `scriptSync.ts`, `bot.ts`, `week.ts` and `jumps.ts` import only from `game/`, `src/features/tools.ts` (and each other), so they run in Node; `snapshots.ts` (which also uses `jumps.ts` and `script.ts`) and `moments.ts` import only from `game/`, `src/guards.ts`, `src/must.ts` and those dev files, and run in Node too. `momentBox.ts` imports nothing and touches only the page. `hook.ts` and `devMenus.ts` also import the engine and scenes. The title screen and the pause menu do not import the dev menus: they reach them only through `scenes/devSeam.ts`, which the dev build fills in at boot. `scriptPreview.ts` imports the engine, scenes and rules and runs only in the browser; nothing in the game imports it. `src/dev/lab/catalogue.ts` imports nothing, `playground.ts` only the rules and `reach.ts` only the spell table and `src/guards.ts`, so they run in Node too; the rest of `src/dev/lab/` imports the engine and scenes.
