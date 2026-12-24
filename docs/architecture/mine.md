# The mine

Wes asked for a randomly made mine where the mage fights new groups of monsters and breaks rock and ore for what they hold. He decided its shape on four cards (2026-12-19): endless floors with a lift at every fifth, the way down by beating every monster on a floor or by finding a hole under a rock (since 2026-12-23 more than one rock hides one, since a single one among about a hundred was hard to find), earth spells breaking rock (ore takes more hits), and a new group of monsters every few floors. It has a folder of its own, `src/features/mine/` (see [Features](features.md)): in `rules/` the rules are `mine.ts`, the floors' layout `floor.ts` and `rooms.ts`, the way in `mountain.ts`, and the tables `tables.ts`; how it looks and sounds is `look.ts`, its dev tools `dev.ts`. Every number, the room pieces and what each depth band holds are Claude's placeholders.

**The way in.** A footpath leaves the town's north edge (the exit `to-mountain`) for the mountainside, `rules/mountain.ts` (30 by 20 tiles): a shelf of bare stone with a mountain round three sides of it, the mine's mouth in the foot of the cliff and the lift's winch beside it (see [The mountain](#the-mountain)). Walking into the mouth (`mine-in`) takes the mage to the first floor. The lift stands there from the start but only works once a lift stop is reached: `areaIn` hands out `mountainWithLift`, the mountain with the lift's exit `mine-lift`, while `world.mine.lift` is above 0. While the spire's light lies on the last mage's seal it stops at floor 5, where the seal is (see [The way down to the mage queen](the-way-down.md)).

**A floor.** `mineFloor(floor, seed)` lays out a floor, 30 by 30 tiles of solid rock, as a 3 by 3 grid of rooms. Each room is a 9 by 9 piece from `rules/rooms.ts`, written as letters: rock, floor, a spot where a rock may stand (`r`), one where a monster may stand (`m`), and where the far hole opens (`o`). One room is the entry room (`ENTRY_ROOM`), with the ladder up against its north wall; the rest are picked at random from `ROOMS`. `passages` joins the rooms with a random tree from the entry room that reaches every room, plus one or two passages more so a floor has a loop, each carved three corners wide from room middle to room middle. A doorway that faces the map's edge stays rock. Next, each room but the entry room gets the band's `outcrops` tries at an outcrop of cave rock, one or two corners each way, standing up out of its floor so a room is broken up rather than one wide hall; an outcrop keeps a clear ring of floor round it (so it never narrows a way to less than two corners or closes off a pocket), off the room's middle row and column and off the monsters' spots. Then each rock spot off a passage holds a rock with the band's chance (`rocks`), and every other open corner of a room holds a loose one with the band's `scatter` chance, so a cave is cluttered rather than a bare hall. Loose rocks never stand on a room's middle row or column, which every passage runs along (a rock beside that line still leaves room to pass, so the rooms always join), in the entry room, or on or beside a monster's spot. Each rock's kind is picked by the band's `mix`. The hidden holes (`holes`, the ids of the rocks over them) lie under the band's `holes` share of each room's rocks, one in eight, and under one at least in every room that has a rock, never in the entry room (a floor with no rock out of it gets a stone for one): about 12 holes under about 95 rocks on an upper floor, so a mage who breaks whatever rock is nearest finds a way down after 6 on average, and after 12 nine times in ten. They are picked with dice of their own, so their number changes nothing else on the floor; the band's monsters stand on monster spots out of the entry room; and the far hole's spot is the `o` of the room farthest from the ladder. The same floor and seed always give the same floor, and the last few are kept (`made`), so nothing is laid out twice a step. The floor is fixed data, like every other area; what changes is in the World.

```mermaid
flowchart LR
  enter["enterFloor(world, floor, by)<br/>a new seed from world.rng<br/>world.mine: floor, seed, deepest, lift, cleared"] --> plan["mineFloor(floor, seed)<br/>rules/floor.ts"]
  rooms["ENTRY_ROOM and ROOMS<br/>rules/rooms.ts"] --> plan
  band["bandOf(floor)<br/>rules/tables.ts: monsters, rocks, mix"] --> plan
  plan --> layout["passages: a tree plus a loop<br/>rocks, the holes under some,<br/>monster spots, the far hole, the ladder"]
  layout -- "monsters spawned as mine:floor:n" --> state["world.areas.mine<br/>actors, and props[rock].chips"]
  state --> here["mineHere(world)<br/>areaIn for the mine"]
  layout --> here
  here --> view["the floor as it stands:<br/>broken rocks gone, cracked at half,<br/>hole-rock-n and hole-open with their exits"]
  step["stepMine (from stepFeatures)"] -- "effect-landed with chip on a rock" --> state
  step -- "rock-chipped, rock-broken, floor-cleared" --> events["events"]
  step -- "spill()" --> drops["Drops"]
```

**Coming onto a floor.** Every exit into the mine (`to` is `MINE`) goes through `enterFloor` (`mineRules.arrive`, which `stepCrossing` asks) instead of the exit's own `at`. `wayIn` says how he came by the exit's id: a hole (`mine-down:...`) is one floor down, the lift goes to `world.mine.lift` (or to the seal's floor while the way down is lit), and the mouth is the first floor (`nextFloor`). `enterFloor` takes a new seed from `world.rng`, so each visit is a fresh floor; it keeps the deepest floor reached and the deepest lift stop (a floor that is a multiple of `LIFT_EVERY`, 5), clears the floor's monsters, their states and its rocks' chips, stands the new floor's monsters, brings down any pieces of a drop still lying on the floor he left, puts the [defenses](defense-night.md) he set down there and did not use back in his pack, and reports `floor-entered`. He arrives in the middle of the entry room. The ladder's exit (`mine-up`) takes him back out to the front of the mouth. The dev script's `floor <n>` and `area mine` do the same as an edit.

```mermaid
stateDiagram-v2
  direction LR
  mountain: The mountain
  floorN: Floor n (a fresh layout)
  floorNext: Floor n + 1
  mountain --> floorN: the mouth (floor 1), or the lift (the deepest stop)
  floorN --> mountain: the ladder
  floorN --> floorNext: a hidden hole, once the rock over it is broken
  floorN --> floorNext: the far hole, once every monster is beaten (floor-cleared)
```

**Breaking rock.** Earth spells break rock the way wind spells cut trees (see [Wood cutting](wood-cutting.md)). An effect with a `chip` (effects.ts) that lands on a rock adds that many chips to it, kept in `world.areas.mine.props[<rock>].chips`. Sprout chips 1 and Overgrowth 3; the earth in Magma and Sandstorm chips 1; nothing else chips. A rock's `toughness` (`ROCKS` in `rules/tables.ts`) is how many chips break it: a stone takes 2 and ore 3, so Overgrowth breaks either at once and Sprout takes two or three casts, and crystal takes 4, as does deepstone, which lies only in the deep band. Below its toughness a rock reports `rock-chipped`, and from half its toughness `mineHere` shows it with its cracked picture. At its toughness it breaks: its item is spilled on the ground (between `min` and `max` of it, see [Drops](drops.md)), it is gone from the floor, `rock-broken` is reported, and if a hidden hole lies under it that opens (`hole-<rock's id>`) with an exit one floor down. The mage's own chip lands like a blow: `pauseFor` holds the world for a tier 1 hit, and a tier 2 one when the rock breaks.

**Beating a floor.** Once no living monster is left on the floor, `stepMine` sets `world.mine.cleared` and reports `floor-cleared`, and the far hole (`hole-open`) opens at the far room's `o`, with its exit one floor down.

**Depth bands.** `BANDS` in `rules/tables.ts` splits the floors into bands, each from its `from` floor until the next band: the monsters that live there, how many a floor holds, how likely a rock spot is to hold a rock, the mix of rocks and the share of them with a hole under them. The upper band (floors 1 to 5) is the first group Wes asked for, the Rubble Mite (a quick chaser, weak to wind) and the Drip Slime (a slow spitter, weak to fire). The deep band (from floor 6) is a stand-in until the next group is made: the same two with the forest's Lantern Shades among them, more of them, and richer rock. Every band shares one cave look for now. `tests/monsters.ts` checks that no two monsters of one band share a weakness.

**How it looks.** The mine's ground is stone with walls of rock, drawn from `cave.png` (see [Areas](areas.md)). The play scene lights the mine as the dead of night whatever the hour (`CAVE_CLOCK`), by a warm light round the mage's staff and a cold blue one at each crystal. A chip plays the toon burst `rock-chip` and pops the chips so far over the rock like a damage number ("2/3", `hitFeelView.ts`); a break plays `rock-break` and kicks the screen; a hole opening plays `hole-open`. The rocks, ladder and lift are upright cards on the HD stage and the holes lie flat (`shapes.json`); the mouth and the mountain are models. `sound.ts` plays `rock-chip`, `rock-break` and `hole-open`, `mine-ladder` on the way in at the mouth and `mine-lift` down the lift, and the `mine` track while he is in the mine. The art is PixelLab's, cut by `scripts/mineart.py` (see [ASSETS.md](../ASSETS.md)).

## The mountain

The mountain is one model, `props/mountain.png`'s, made from the map: `art-src/models/mountain.ts` reads the rock on the area's own ground and builds the cliff up from its edge, so where the mage is stopped is where the stone stands. `npm run models` writes it to a file like every other model (see [Models](../ASSETS.md#models)), so after changing the rock in `mountain.ts` it has to be run again; `tests/models.ts` fails until it is, and checks that the stone covers no ground he can stand on.

```mermaid
flowchart LR
  foot["FOOT in rules/mountain.ts:<br/>how far down the rock comes, column by column"] --> ground["the area's ground:<br/>rock, which nothing walks into"]
  ground --> line["cliffFoot: the line of the cliff's foot,<br/>just behind the rock's edge"]
  line --> steps["cliff: a wall leaning back, a ledge, and again,<br/>four times (STEPS)"]
  steps --> glb["assets/models/props/mountain.glb"]
  steps --> trees["small pines and bushes on the ledges"] --> glb
  spur["the spur of rock over the mouth"] --> glb
```

- **The shape.** Each column of the cliff is one spot of the foot with a run of points above it, each higher and further back, moved a little by a fixed hash of its place; a flat piece of rock is laid between every four. The picture is laid as tiles that run on from one piece to the next. Only the lowest row of the first wall throws a shadow on the shelf. The rock runs on past the sides and the top of the map.
- **The ground under it.** `Area.rockStands` says this area's rock stands up as a model, so `tileCorners` draws bare stone there and not the mine's painted walls (`cave.png`).
- **The mouth.** `props/mine-mouth.png` has a model of its own, `mouth`: the rock as drawn round an arched opening, the timbers and the lantern standing in front of it, and a floor running back into the dark. The spur of rock it is cut into belongs to the mountain's model. At night the lantern lights the rock and the ground before it (`propLights`).
- **Looking up at it.** `Area.skyline` is how far past the top edge of the map the camera may look, 72 pixels here. The nearer the mage comes to the cliff, the more of it is seen (`playCorner` in `scenes/playCamera.ts`).
- **The old stair.** The cliff steps back west of the mouth, where the old stair to the queen's hall opens (see [The way down to the mage queen](the-way-down.md)); until then a boulder lies there.
- **Older saves.** There used to be room to stand behind the mouth and the lift. A mage saved there is set down on the nearest free spot (`outOfRock` in `save.ts`).

The heights, the ledges and where the rock comes down are Claude's picks.
