# Playtest menus, snapshots, moments and replays

Dev build only. Tools so that trying a change does not start with a new game: snapshots, prepared moments a preview page opens in; moments, the playtester's own game kept under a name; replays, the last minutes of a game played again; and two menus. Jump to, on the title screen and in the pause menu, lists the parts of the game and starts play from a kept moment, a snapshot or a point of the first week; Start again in the pause menu begins that moment afresh; and Cheats, beside it, changes the game being played. The menus live in `src/dev/devMenus.ts` (`JumpOverlay`, `CheatsOverlay`, and `Grid`, a menu of buttons in two columns). They work by key and by tap, so they work on a phone too.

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
  boot["main.ts boot, DEV_TOOLS<br/>installDevMenus()"] --> seam["scenes/devSeam.ts<br/>jump, pause, beforeStep"]
  seam --> titlebtn["TitleScene: Jump to"] --> jumpmenu["JumpOverlay<br/>a part of the game (topics.ts),<br/>then one of its moments"]
  jumpmenu -- "from the title" --> play["new PlayScene(world)<br/>saves into the one slot"]
  seam --> pausebtn["PauseOverlay"] -- "Cheats" --> cheats["CheatsOverlay<br/>the CHEATS table"]
  pausebtn -- "Jump to" --> jumpmenu
  pausebtn -- "Start again" --> starts["starts: how this game began"] -- "the same moment afresh" --> look
  jumpmenu -- "from the pause menu" --> look
  cheats -- "Keep this moment" --> stored["local storage<br/>spellhaven.moments"]
  stored --> jumpmenu
  cheats -- "Copy this moment" --> box["momentBox<br/>a code"]
  box -- "Paste a code, Load" --> stored
  box -- "Paste a code, Load" --> look
  cheats -- "edits the World directly" --> world["the play scene's World"]
  cheats -- "Speed" --> speed["dev.speed<br/>main.ts steps 1, 2, 4 or 8 times"]
  cheats -- "Frame timer" --> timing["dev.timing<br/>main.ts shows fps and frame time,<br/>and what went on in the longest wait"]
  cheats -- "Auto dash" --> dash["devSeam.autoDash<br/>controls.ts asks for a dodge every step"]
  cheats -- "Stage size" --> rows["dev.stageRows<br/>main.ts sizes the #hd canvas again"]
  cheats -- "Sleep until morning" --> sleep["PlayScene.sleepSoon()<br/>the night's rules run"]
```

**The seam.** `src/scenes/devSeam.ts` is an object with two optional builders, `jump` (the title screen's menu) and `pause` (the buttons the dev build adds to the pause menu), the Cheats menu's `autoDash` switch, `beforeStep`, which the play scene tells each step's intent for the recorder, and `debugText`, the dev overlay's words. `installDevMenus()` fills it in at boot, behind the `DEV_TOOLS` flag in `main.ts`. The title screen shows Jump to, and the pause menu Start again, Jump to and Cheats, only when it is filled, so the player build has neither button and packs none of the dev code.

**Jump to.** `makeJumps()` in `src/dev/jumps.ts` has the week bot (`src/dev/bot.ts`, `playWeek` in `src/dev/week.ts`, see [Verification tools](verification-tools.md)) play the first week from New game through the real rules, and keeps the World as save text at each point it passes, through `playWeek`'s `watch` option:

| Point | When |
| --- | --- |
| `square` | Day 1, once Maren has let him loose in the square (the story's beat is `meet`) |
| `first-jobs` | Day 1, once the villagers' first jobs are done (the story's beat is `ask-maren`) |
| `arrived` | Day 1, once the arrival is done (the story's beat is `tower`) |
| `day-2` to `day-8` | Each `day-started`: the morning, at home |
| `day-N-evening` | 6 PM of a defense day (day 7 in the first week), with the day's preparing done and the night still to come |

A point whose day has a defense night (`isDefenseDay`) carries `night: true`. The menu draws its button with red words, "(raid)" after its name and a moon at each end, so the days that matter most for a playtest stand out.
None of the points is a stored file, so they cannot go stale: each is a state the current rules produce. `vite build` runs `makeJumps()` for the dev build and packs the result in as the define `__JUMPS__` (see [Build and publish](build.md)). The dev server leaves it undefined, and the page plays the week itself the first time the menu opens, which takes about 2 seconds while the menu says so. `jumpWorld(jump)` turns a point back into a World with `loadSave`, a fresh one each call.

**The menu's order.** The menu opens on the parts of the game, each with its icon: the topics of `src/dev/topics.ts`, the newest part first, so what was built last is at the top. Choosing one lists its snapshots, and the week's points stand under The first week. A page with kept moments has them as the first button, newest first. Closing a list of moments goes back to the parts. A topic also names the pages of `docs/architecture/` it stands for, which is what the check below reads.

Opened from the title screen, a jumped game is played like any other and saves into the one save slot; when a save exists, the menu's foot says the jump takes its place. Opened from the pause menu, the game jumped into takes the place of the one on screen as a `PlayScene` made with `keep: false`, so it never saves. A kept moment this build can no longer read does nothing when chosen.

**Start again.** A game begun from the menu, or a page opened in a snapshot, remembers how it began (`starts` in `devMenus.ts`, by its World), and its pause menu has a Start again button: the same moment afresh, in two taps, for trying a thing over and over. A game that saves goes on saving after it. A game begun any other way has no such button.

**Every part of the game has one.** `tests/snapshots.ts` fails, saying what to add, when something can be played but not jumped to: a page of `docs/architecture/` that no topic names (pages about how the game is built are listed in the test), a topic with no moment, a folder of `src/features/` that is not in `TOOLS`, an area no snapshot starts in, or a kind of monster no snapshot starts by. A feature's `recipes` may not be left out or empty, or it does not compile.

**Snapshots.** A snapshot is a prepared moment a preview page can open in, so that looking at a change does not start with a new game. It is not a stored file but a recipe in `RECIPES` (`src/dev/snapshots.ts`): an `id` (lower case words joined by dashes, used in a link and a build), a `topic`, the part of the game it is listed under, a `label` for the menu, `from`, the jump point it starts from, and `script`, lines of the dev script (`src/dev/script.ts`, see [Verification tools](verification-tools.md)) run on that point's World. `makeSnapshot(recipe, jumps)` plays one recipe and keeps the World as save text, and throws, naming the recipe, if its point is missing or a script line fails; `makeSnapshots(jumps)` plays them all in order. Every build plays the recipes through the rules being built, so a snapshot is always a state those rules accept. `snapshotWorld(snapshot)` turns one back into a World with `loadSave`, a fresh one each call.

| Snapshot | Starts from | What its script does |
| --- | --- | --- |
| `tower-guide` | `first-jobs` | `clear; tp 21.3 13.4; face n; wait 2`: in front of Maren, who calls to Wick to show him the way to the tower as soon as he talks to her |
| `lessons` | `square` | `clear`: the first day from the square, with everybody still to meet and the four jobs still to be asked |
| `lesson-fire` | `first-jobs` | `lesson lantern; clock 10:00; tp 19 17.4; face n; mana 100; wait 2`: before Wick's dark lantern, with the job taken and the marker on the Fire rune |
| `lesson-water` | `first-jobs` | `lesson field; clock 10:40; tp 5 22.3; face e; mana 100; wait 2`: beside Tobin's dry field |
| `lesson-earth` | `first-jobs` | `lesson boulder; clock 11:20; tp 37.6 13.8; face n; mana 100; wait 2`: before the boulder at the smithy |
| `lesson-wind` | `first-jobs` | `lesson washing; clock 12:00; tp 17 11; face n; mana 100; wait 2`: before Maren's wet washing |
| `lesson-shapes` | `day-2` | `area town; lesson practice; clock 9:00; tp 27.6 18.2; face e; mana 100; wait 2`: among Old Fen's targets, facing the straw one |
| `lesson-new-shape` | `day-3` | `area town; clock 9:00; learnt ring; tp 20 17; face s; mana 100; wait 2`: with Ring just learned and its button pointed out |
| `town-morning` | `day-2` | `area town`: the square on a free morning |
| `walk-home` | `day-2` | `area town; clock 17:58; tp 24 17; face s`: the square two minutes before the villagers leave work, with room to walk every way: the place to look at faces while everyone moves |
| `forest` | `day-3` | `area forest` |
| `beach` | `day-3` | `area beach`, at the morning's low tide |
| `mine` | `day-5` | `area mine`: a fresh floor 1 |
| `mine-deep` | `day-5` | `floor 6`: a fresh floor 6, at its ladder |
| `mine-traps` | `day-5` | `give trap 3; give ward 2; give barrier 2; bar trap 2; bar ward 3; bar barrier 4; floor 6; mana 999`: on floor 6 with all three defenses on the hotbar |
| `trail` | `day-5` | `teach; floor 5; area hill; clock 7:00; tp 16.2 15.2; face w; mana 99`: before the ball of fire by the tower, with every shape and the lift already going to floor 5 |
| `trail-seal` | `day-5` | `teach; floor 5; mana 99`: on the mine's fifth floor, by the fading seal |
| `queen` | `day-5` | `teach; give potion-blue 6; give potion-red 6; area hall; mana 999`: at the door of the mage queen's hall, with every shape, both rune slots and potions |
| `way-seal` | `day-6` | `teach; give potion-blue 6; give potion-red 6; way 0; floor 5; mana 999`, with `floor 5` six times over, since the sixth layout has the seal in the middle of the map: on the mine's fifth floor, beside the seal with the spire's light on it |
| `siege-begins` | `day-6` | `teach; give potion-blue 6; give potion-red 6; way 1; siege before; area mountain; tp 12.1 7.4; face north; mana 999`: before the open old stair on the mountain. Walking down it starts the queen's attack |
| `siege-ends` | `day-6` | `way 1; area hall; siege won` after the same start: in the queen's hall with her gone. Walking out of it ends the night |
| `siege-dawn` | `day-6` | `way 1; siege dawn; area mountain; tp 12.1 7.4`: the morning after, with the walk home to the inn ahead |
| `supper-asks` | `day-8` | `teach; give potion-blue 6; give potion-red 6; way 1; supper first; area town; clock 10:00; tp 25.6 17; face n; mana 999`: the queen is gone and the town is safe. Walking up to Maren gets him asked to the first supper |
| `supper-lamps` | `day-8` | The same start, then `clock 16:55; tp 27 19.5`: on the square five minutes before the table and the lanterns come out |
| `supper-first` | `day-8` | The same start, then over to the hill until the bell has rung, and `area town; tp 27.6 17.4; face n`: at the table with everybody waiting. Sitting down opens the last scene of the story |
| `supper-later` | `day-8` | As `supper-first` with `supper later`: an evening after he has been to three |
| `meadow` | `day-2` | `area town; teach; regrow; job tobin-plots; clock 10:00; tp 15 16.8; face w; mana 100`: beside the tall grass at Tobin's farm, with every shape, both rune slots and his plots to water |
| `wildfire` | `day-3` | `area forest; teach; regrow; clock 13:00; tp 27.6 11.8; face e; mana 100`: before the forest's far clearing, its monsters standing in tall grass |
| `mage-moves` | `day-3` | `area forest; teach; regrow; clock 10:00; tp 25.5 11.8; face s; mana 100; give bread 9; bar bread 2; hold staff; monster bramble-imp 30.5 11.8`: a forest path with every spell, bread in the second slot and one Bramble Imp to lock onto, for looking at the mage's own animations in every direction |
| `raid-ways` | `day-4` | `area town; teach; clock 9:00; mana 100; give trap 3; give ward 3; give barrier 4; tp 31 16; face n; wait 2; hold barrier`: the morning of the first raid with a barrier in hand, and the red arrows of the ways the monsters will walk on the roads round him |
| `raid-meadow` | `day-7-evening` | `area town; teach; regrow; clock 20:56; tp 38.4 14.6; face e; mana 100`: by the grass the raid comes in through, just before the bell |
| `raid-day` | `day-4` | `area town; teach; clock 6:20; tp 20 17; face s; mana 99; wait 2; rune 1; rune 2; wait 2`: the morning of a raid day, with the skull by the clock, every shape's button and a spell of two elements made |
| `raid-eve` | `day-7-evening` | `area town`: 6 PM before the night |
| `raid-night` | `day-7-evening` | `area town; clock 20:58`: the bell rings within half a minute |
| `raid-domes` | `day-7-evening` | `area town; give barrier 2; tp 33 16; clock 20:50`: the mage beside a sleeping barrier ten minutes before the bell, with two more barriers in the bag |
| `stormglass` | `day-6` | `floors 3; upgrade pot; wait 2; upgrade crystal; wait 2; upgrade rack; wait 2; upgrade still; wait 2; upgrade door; wait 2; upgrade stormglass; wait 2; area tower-top; tp 4.7 5.6; face n; mana 999; give potion-blue 6; weather clear; forecast clear`: at the stormglass on the tower's top floor, with every upgrade built, the day before a raid |
| `weather-rain` | `day-6` | `area forest; weather rain; forecast fog; clock 9:00`: a rainy morning in the forest |
| `raid-storm` | `day-7-evening` | `area town; weather storm; clock 20:50`: ten minutes before the bell, in a thunderstorm |
| `raid-fog` | `day-7-evening` | `area town; weather fog; clock 20:50`: the same in fog |
| `tower-rich` | `day-8` | `gold 900; give wood 20; give stone 20; give ore 20; give firewood 10; give thorn 10; give shroom 6; give crystal 6; area town; tp 33.7 11; face n; clock 9:00`: at Isolde's order book with the gold and materials for every upgrade |
| `looks` | `day-2` | `area town; tp 25 19; clock 17:10`: south of the square in the late sun, with lawn, paving, a house and the pond in view, for a change to the stage's light or ground |
| `gossip` | `day-2` | `area forest; wait 2; recall beat bramble-imp 2; recall felled; area town; tp 22.5 15.5; face n; clock 8:00; wait 2`: in the square as Wick and Fen set off with news, by the washing line and the hearth |
| `cutscenes` | `day-3` | `day 1; area tower`: waking on the day of the first raid, with the morning's cutscene. The scouts come as he walks into town, and the dusk look at the gate at 6 PM (lying down at the bed skips to it) |
| `town-dark` | `day-2` | `area town; tp 8 16; face e; clock 21:00; wait 2`: at the west end of town on a quiet night, with the walk east past every lamp ahead of him, for how smoothly the town runs after dark |
| `hill-path` | `day-3` | `unwild; area hill; clock 16:30; tp 21.4 16.2; face n; mana 100`: at the foot of the slope up to the tower in the late sun, the ledge on his left |
| `hill-ledge` | `day-3` | `unwild; area hill; teach; clock 9:00; plot 13 15 herb 2; plot 14 15 shroom 3; plot 13 16 herb 1; tp 16.5 15.6; face n; mana 100`: in the garden under the ledge, which he cannot walk up, with every shape to cast at it |
| `hill-dark` | `day-3` | `unwild; area hill; clock 21:00; tp 21.5 13; face s; wait 2`: on the high ground by the tower's lamps after dark |
| `forest-ledge` | `day-3` | `area forest; teach; clock 15:30; calm; tp 12.6 18.4; face n; mana 100`: in the south grove, with the ledge over it on both sides of the footpath and calm monsters round him |
| `forest-climb` | `day-3` | `area forest; teach; clock 16:30; tp 25.6 11.6; face e; mana 100`: on the path where it climbs to the far clearing, with the monsters above him |
| `beach-bluff` | `day-3` | `area beach; clock 9:00; tp 22 5; face s; mana 100`: where the road comes down through the bluff onto the sand |
| `town-ledges` | `day-3` | `area town; teach; clock 10:00; tp 24 22.4; face n; mana 100`: on the south road where it climbs to the square, with the ledge over the farm on his left and its end on his right |
| `town-shelf` | `day-3` | `area town; teach; clock 16:00; tp 9.4 7; face n; mana 100`: on the path up to the shelf behind the houses |
| `town-slope` | `day-3` | `area town; teach; clock 9:00; tp 31.5 16.6; face s; mana 100`: at the top of the green slope from the square to the pond |
| `town-level` | `day-2` | `grow; townxp 29`, Maren's cold hearth asked for and taken, `area town; tp 18.2 13.6; face n; mana 999`: before the hearth, and one fire spell on it is the job that takes the town to level 2 |
| `town-huts` | `day-2` | `grow; clock 10:00; area town; tp 21 24.6; face w`: outside Tobin's hut as a new game has it, off to one side, so its side wall shows |
| `town-store` | `day-5` | `grow`, three homes stone, `townlevel 4; gold 400; clock 10:00; area town; tp 28.8 12.6; face n`: at the stall, with the goods of levels 2 to 4 for sale and the next level's at the foot of the list |
| `town-streets` | `day-5` | `grow`, everything built, `townlevel 7; gold 400; clock 17:30; area town; tp 25 16.6; face s`: on the square of the finished town before dusk, its roads cobbled and its lamps about to light |
| `growing-town` | `day-2` | `grow; build farmhouse stone; townlevel 3; gold 400`, materials for the tower's first repairs, `area town; tp 26.6 18.3; face n`: at the load of stone on the square, with Tobin's home already stone |
| `growing-bath` | `day-5` | `grow`, three homes, the bathhouse and one tower upgrade built, the gate's stones laid, another load waiting, three patches of the hill cleared, `area town; tp 36.2 19.4; face e`: before the bathhouse's pool |
| `growing-gate` | `day-5` | `grow`, every building built and the hill cleared, `area town; tp 43 18.6; face n`: before the way gate |
| `tower-ruin` | `arrived` | `floors 0; area hill`, by the ruined tower's door at 10 AM: the rubble to clear is on his left, and clearing it wakes the rune stones |
| `tower-plans` | `day-5` | `floors 1`, the rubble and the weeds by the door cleared, two requests finished, all the stone and a little of the ore the workshop takes in the bag: before the plans, with something still missing |
| `tower-workshop` | `day-5` | `floors 1`, the rubble and the weeds by the door cleared, six requests finished and the workshop's materials in the bag: before the plans by the tower's door |
| `workshop` | `day-6` | `floors 2; unwild`, the bench mended, the copper still built and the makings of a few potions in the bag, `area tower-workshop`: inside the workshop, before its bench |
| `spire` | `day-6` | The tower finished with every upgrade built and the seal mended, `light wait; weather clear; clock 18:30`: by the tower's door at dusk, the four stones waiting to light the spire |
| `shield-charge` | `day-7-evening` | The same tower with its spire lit, `light 0; clock 17:00`: by the door on the day of a raid, with no stone charged yet |
| `raid-shield` | `day-7-evening` | `light 4; area town; clock 20:50`: before the inn ten minutes ahead of the raid, with every stone charged |
| `tower-top` | `day-6` | `floors 2`, the hill cleared, 14 requests finished, the top floor's materials in the bag and enough for the stormglass: before the plans |
| `mountain` | `day-5` | `floor 5; area mountain; clock 9:00`: before the mine's mouth, with the lift going to floor 5 |
| `furniture` | `day-3` | `area tower; tp 6.2 5; face n`: at home by the armchair, ready to lift it |
| `request-board` | `day-2` | `area town; clock 9:00; tp 26.7 12.7; face n`: before the request board with several notes on it |
| `jobs` | `day-5` | `area town; teach; gold 50; job wick-cat; job tobin-beetles; job maren-hearth; job daily-washing; job daily-trough; job isolde-forge; tp 26.5 12.8; face n; clock 9:00; mana 999`: at the board, with six jobs open: three marks over heads, notes on the board, the cat on the roof |
| `reactions` | `day-3` | `area forest; teach; regrow; clock 11:00; calm; tp 31 11.6; face e; mana 999; give potion-blue 9; monster bramble-imp 33.4 11.6`: before a Bramble Imp and the others of the clearing, all standing still, with every shape, for trying shapes, states and reactions |
| `spell-crowd` | `day-3` | `unwild; area hill; teach; xp 1000; wait 2; clock 11:00; calm; tp 25 13.4; face e; mana 999; give potion-blue 9; monster capling 26.6 13.4; monster bramble-imp 27.6 12.8; monster capling 27.8 14.1; monster bramble-imp 25.6 11.7; monster capling 23.2 12.6; monster bramble-imp 23.3 14.2; monster capling 25.2 15.2`: by the tower's fence with seven monsters standing still around him, some ahead and some behind, for seeing how many a spray, a ring or a wall catches |
| `skills` | `day-5` | `area town; xp 150; wait 2; learn thick-cloak; learn deep-well; clock 9:00; wait 2`: on the square with five skills learned and three points to spend: the grimoire opens on the skill tree |
| `twin-runes` | `day-8` | `area town; xp 130; wait 2; learn thrift; learn walking-words; learn free-magic; clock 9:00; mana 999; wait 2`: on the square with the Magic branch walked down to its last skill and the points for it: learn Twin runes and cast two runes together |
| `skills-late` | `day-5` | `area town; xp 1000; wait 2; learn green-thumb; learn thrift; learn deep-well; learn walking-words; learn fresh-spring; learn free-magic; learn nimble; learn thick-cloak; learn power; learn woodcraft; learn good-neighbour; learn rock-reader; clock 9:00; wait 2`: the skill tree nearly full, with the points for the rest of it |
| `skills-fight` | `day-5` | `unwild; area hill; teach; xp 1000; wait 2; learn thrift; learn walking-words; learn free-magic; learn nimble; learn power; learn second-breath; clock 11:00; mana 999; give potion-blue 9; tp 23 12.9; face ne; hp 12; monster bramble-imp 29 11.4; monster bramble-imp 29.5 12.8; monster lantern-shade 30 12`: on the hill with little health left and three monsters coming, with Second breath and Free magic learned |
| `monster-row` | `day-3` | `unwild; area hill; teach; clock 11:00; calm; tp 25 13.4; face n; mana 999; give potion-blue 9; give potion-red 9; monster bramble-imp 22.0 10; monster capling 23.4 10; monster lantern-shade 24.8 10; monster shell-crab 26.2 10; monster dusk-moth 27.6 10; monster bark-ram 22.4 11.6; monster balm-toad 24.0 11.6; monster rubble-mite 25.6 11.6; monster drip-slime 27.2 11.6`: by the tower's fence, before one of every kind of monster but the bosses, all standing still (Cheats wakes them) |
| `briar-mother` | `day-5` | `unwild; area hill; teach; clock 11:00; mana 999; give potion-blue 9; give potion-red 9; tp 23 12.9; face ne; monster briar-mother 27.2 10.6`: the boss alone on the hill, in daylight |
| `slag-golem` | `day-5` | `unwild; area hill; teach; clock 11:00; mana 999; give potion-blue 9; give potion-red 9; tp 23 12.9; face ne; monster slag-golem 27.2 10.6`: the same with the other boss |
| `nets` | `day-5` | `area beach; teach; job daily-nets; clock 13:00; tp 36 15.6; face s; mana 999; give potion-blue 9`: at the neck of the creek with Isolde's nets behind him and the sea coming in |
| `high-tide` | `day-3` | `area beach; clock 18:30; tp 22 15.4; face s`: at the water's edge with the sea nearly at its highest |
| `garden` | `day-5` | `unwild; area hill; clock 8:00; plot 12 15; plot 13 15 herb; plot 14 15 shroom 1; plot 12 16 herb 1; plot 13 16 herb 2; plot 14 16 shroom 3; tp 13.5 17.6; face n; mana 999; give herb-seed 6; give shroom-spore 6; give potion-blue 6`: behind his beds on the hill: an empty plot, dry crops half grown and ripe ones, seeds in the bag |
| `store` | `day-5` | `gold 200; give herb 8; give shroom 8; give shell 5; give potion-red 2; area town; tp 28.8 12.4; face n; clock 9:00`: at the stall with gold to spend and things to sell |
| `bench` | `day-2` | `floors 1; gold 100; give herb 8; give shroom 6; give honey 3; give salt 3; area tower; tp 1.9 5.6; face n`: at the broken bench at home, with what mending it and a first brew take |
| `wood` | `day-3` | `area forest; teach; clock 9:00; tp 8 10; face n; mana 999; give potion-blue 6`: under an oak in the forest, for wind spells |
| `raid-first` | `day-4` | `area town; teach; mana 999; clock 20:55`: five minutes before the first raid's bell, the small one of day 4 |
| `raid-boss` | `day-7-evening` | `area town; teach; give potion-blue 9; give potion-red 9; clock 20:59; wait 90; wave 5; mana 999`: the raid is on and its last wave, with the boss, walks in within a second |

A page opens in a snapshot in one of two ways. Its link names one, `#snapshot-<id>` (as `index.html#snapshot-mine-deep`; a claude.ai page is handed only a plain name of letters, digits and dashes after the `#`, so that is the form, and `#snapshot-<id>` reads the same elsewhere), which `snapshotInLink(hash)` reads. Or its build names one: `PREVIEW_SNAPSHOT=<id> npm run build` packs the id in as `__OPEN_IN__`, and a name that is not a recipe fails the build, listing the ones there are. The link wins over the build. At boot, `openingWorld(location.hash)` in `devMenus.ts` gives that snapshot's World, and `main.ts` starts a `PlayScene` with it and `keep: false` in place of the title screen, so a preview page never saves over a game. A link that opens the asset lab (`#lab`) keeps the lab on screen: the snapshot is opened only while the title screen is still the scene. A link that names no snapshot this build has gets the title screen. The player build packs no snapshots and opens on the title screen whatever its link says.

A PR adds a recipe when its change shows best somewhere none of them reaches: a row in `RECIPES`, starting from the nearest jump point, with script lines that put the mage where the change shows. It builds its preview page with `PREVIEW_SNAPSHOT=<id> npm run build` and says in the PR description which snapshot the page opens in. `tests/snapshots.ts` plays every recipe.

**Moments.** A moment is the game being played, frozen by the playtester under a name, so it can be tried again and again, moved to another page, or handed to whoever is fixing a bug. Unlike a snapshot it is stored: save text read back through `loadSave`, which brings an older one up to the current rules or refuses it. `src/dev/moments.ts` is the pure part. `momentOf(world)` names a moment by its day, hour and area (`Day 3 2:10 PM forest`). A page keeps its moments in local storage under `spellhaven.moments`, newest first and at most `MOMENTS_KEPT` (6): `withMoment` adds one at the head and drops the oldest, and `momentsFrom` reads the stored text, giving an empty list for anything that is not one. A moment travels as a code, one line of text: `momentCode` writes the mark `SPELLHAVEN-MOMENT-1:` and then the moment's name and save as gzipped JSON in base64, and `momentFromCode` reads it back, ignoring spaces and line breaks a chat or a mail adds, and gives null for text that is not a code, a damaged code, or a save `loadSave` cannot read.

The code is copied from and pasted into `momentBox` (`src/dev/momentBox.ts`), a plain page text box over the game with Copy or Load and Close buttons, not a drawn menu: a phone's own copy and paste work in it wherever the page is shown, which the clipboard does not always do for a page inside another app. Copy uses the clipboard where the page may, and otherwise leaves the text selected for the phone's own Copy. The game hears no key or tap while the box is open.

**Replays.** The rules use no clock and no dice but the World's own, so the same start and the same intents always give the same game. `src/dev/recording.ts`, which is pure, rests on that: a `Recording` is a World as save text and the intents asked of it, held ones written once with a count, and `replay` plays it to the very same World, event for event. The bot's whole first week, over 100,000 steps, packs to about 14 KB.

```mermaid
flowchart LR
  play["PlayScene.stepRules"] -- "devSeam.beforeStep<br/>the World and its next intent" --> flight["replays.ts: a Flight a scene<br/>ten legs of 20 seconds,<br/>the oldest dropped"]
  hand["a cheat or a dev script<br/>changed the World"] -- "changedByHand: starts afresh" --> flight
  flight -- "Watch the last minutes" --> film["Film<br/>the World after any step"]
  flight -- "Copy the last minutes" --> code["a code: the build's commit, the recording,<br/>and the mark of the World it ended in"]
  code -- "Paste a code" --> film
  code --> term["npm run replay, npm run drive"]
  film --> scene["ReplayScene<br/>a PlayScene stepped by the film"]
  scene -- "Play from here" --> game["new PlayScene(world)"]
  scene -- "Close" --> back["the game it was opened from"]
```

- **What is kept.** `replays.ts` gives each play scene a `Flight`, which writes legs of `LEG_STEPS` (20 seconds) and keeps `LEGS` (10) of them: always the last three minutes, once that much is played. Each leg starts with the World as save text. A cheat or a dev script that changes the World is no step of the game, so the flight starts afresh after one; steps under a menu or a line of talk are none either, because the game stands still there.
- **Watching.** `ReplayScene` steps a play scene of its own with the film's intents, so the world, its effects and its sounds are as they were. Menus, talk and cutscenes do not open in it. The bar at the bottom holds and goes on, jumps five seconds either way, and its track can be dragged. `Film` keeps the World every 10 seconds of the film, so a jump plays at most that much again. "Play from here" goes on with the game from what is showing. From a game's own last minutes that is the same game gone back in time, and it saves if that one did; from a pasted code it never saves. "Close" goes back to the game the replay was opened from, untouched.
- **As a code.** The mark `SPELLHAVEN-REPLAY-1:`, then the recording, the commit of the build that made it (`build.ts`) and a short mark of the World it ended in (`markOf`), packed as a moment's code is (`codes.ts`). A code replays exactly only on rules that play as that build's did: another build may well open it, but the game can come out differently, and `npm run replay` says at the end whether it did. A code made from a game something else had changed says "will not replay exactly" over its box.

**Cheats.** `CHEATS` is a table of buttons, in the menu's order, each a label and what it does:

| Cheat | What it does |
| --- | --- |
| Keep this moment (N kept) | Keeps this game as a moment on the page (`momentOf`), where the Jump to menu lists it |
| Copy this moment | Shows this game's moment code in the moment box, to paste into another page's dev build or send to whoever is fixing a bug |
| Watch the last minutes | Opens the recording of this game's last minutes in the replay scene, 15 seconds before its end |
| Copy the last minutes | Shows that recording's code in the moment box, with how many seconds it holds |
| Paste a code | Opens an empty moment box. Load keeps a pasted moment and starts it as a game that never saves, opens a pasted recording in the replay scene, or says the text is not a code this build can read |
| Forget kept moments | Clears the page's kept moments |
| Spell lab | Opens the asset lab's test ground on its [spell reach sliders](asset-lab.md#spell-reach) |
| Gold +100 | Adds 100 gold |
| 5 of every item | Five of every item but the staff into the bag |
| Unlock runes, bench, defenses | Every rune's unlock, brewing and the defenses |
| Full health and mana | Fills both bars |
| Monsters: calm / awake | Switches `world.monsters.calm` |
| Speed: 1x / 2x / 4x / 8x | Steps `dev.speed` round those four (see [Loop and screen](loop.md)) |
| Frame timer: off / on | Switches `dev.timing` (`src/dev/hook.ts`): `main.ts` then times each frame it draws and shows, top centre, the frames a second, the average and worst script time of a frame, the longest gap between two drawn frames with the script time of the frame that ended it, and the most steps one frame took, all over the last second (see [Verification tools](verification-tools.md)). A second line, `in gap: stall N  touches N late N  resize N  calls N  hands N  after N`, says what went on during that longest wait: `stall` is the longest a 4 ms timer came late (the page itself was held up), `touches` the pointer downs, ups and cancels and `late` the most a pointer event came late (now less its `timeStamp`), `resize` the window's resizes, and `calls` the frames the screen asked for in that wait, `hands` the milliseconds the game's own pointer and touch handlers took, and `after` the longest the browser kept the page once a frame's drawing was handed over (how late a message posted at the end of the frame arrived). The line ends with `stage N draws N tris N tex N KB sent`: the draw calls and triangles of the stage's last frame and the textures it holds, Three.js's own count, and the KB of pictures sent to the graphics card a frame over the last second (`Diorama.info`). A long wait with no stall is the screen not asking for frames; with one, the page was busy |
| Auto dash: off / on | Switches `devSeam.autoDash` (`src/scenes/devSeam.ts`): `readControls` in `controls.ts` then asks for a dodge on every step, with no key or tap, so the mage dodges whenever he can. For telling a slow dash from slow taps on a phone |
| Stage size: full / 2x / 1x | Steps `dev.stageRows` (`src/dev/hook.ts`) round 1600, 768 and 384: the most rows of pixels the HD stage's canvas is drawn at (384 is one for each game pixel). `main.ts` sizes the canvas again when it changes (see [Speed](hd-stage.md#speed)). For trying a lighter stage on a phone |
| Clock +1 hour | Moves the clock an hour on, no further than a minute before the day ends |
| Skip to 6 PM | Moves the clock to the evening, if it is earlier |
| Sleep until morning | Stands the mage at his bed in the tower and has the play scene press sleep (`PlayScene.sleepSoon()`), so the night's rules run as they would for a player |
| Go to: each area | One button per area: the mage goes to where the area starts him, and the shots in flight are dropped |

A cheat edits the World directly, as the dev script's edits do; it is a tool, not a rule. The ones that move the mage (sleep, Go to) shut every menu, so the game goes on at once; the rest leave the menu open and their labels show the new state. `tests/jumps.ts` runs every cheat and checks that the World still steps and saves; `tests/snapshots.ts` checks the snapshots and the pure part of moments.
