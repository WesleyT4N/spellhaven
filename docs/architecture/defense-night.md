# The defense night

`src/game/defense.ts` and its parts in `src/game/defense/`, with the tables `data/wards.ts` and `data/waves.ts`. Decided in the design: a defense night comes every third day (see [The day loop](day-loop.md)), it is lost when monsters break into the inn, the villagers shelter there, there are three defenses (a damage trap, a slowing ward, a barrier that blocks a path), the day of a night shows signs of it. That the first night is day 4 is Claude's reading of "every third day" and not yet confirmed. Everything else here is a placeholder Claude picked, marked as such below.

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

**Defenses.** A defense is a row of `data/wards.ts`, an item of the same id in `data/items.ts`, and once set down a `Placed` record: where it is and how many firings it has left. Each takes up a square of ground 2 by 2 tiles (`feetOf`; a 4 by 4 square was tried and fits almost nowhere between the props that line the town's roads). A defense is an ordinary item. The bag screen's Craft tab (`scenes/overlays/craft.ts`, from day 3; C opens the bag on it) asks through `intent.act`, like the store: `{ kind: 'make', ward }` turns its cost in materials into the item, which goes in the pack and onto the hotbar. With the item in hand the action key sets one down (`{ kind: 'place', ward }` does the same for scripts): snapped to the tile grid (`placeSpot`: the block of whole tiles that starts at the tile next to the one he stands on, the way he faces, lined up with the nearest tile edge across that), and the item leaves the pack. While one is in hand the play scene draws the square it would take, pale where it can go and red where it cannot. The interact key picks up the nearest one whose ground is within 28 pixels when it reaches nothing else (`pickUpDefense`, after `stepInteract`; `{ kind: 'lift' }` does the same for scripts), and it goes back in the pack if it has not been used. `makeRefusal` and `placeRefusal` say why not: `locked`, `far` (neither in the town nor in the mine), `safe` (in the town once no more nights come), `busy`, `full` (ten stand in that area already), `items` (materials to make, or none made to place), or `spot` (the whole square must be clear ground, off water, exits and the inn's doorstep, and clear of other defenses). Placing one within 240 pixels of a gate notes the deed Old Fen's request waits for.

| Defense | What it does |
| --- | --- |
| Ember trap | A rune ring on the ground. When a monster is within 30 pixels of its middle it lands its effect on every monster within 52, through `landEffect`, then rests 50 steps. Three bursts and it is gone |
| Frost ward | A cluster of standing crystals. Once a second it lands a `slow` effect on every monster within 88 pixels that is up to something (a monster dozing where it lives does not wake it). Thirty pulses. An earth spell on its ground makes a mud moat (below) |
| Barrier dome | Nothing but a rune ring on the ground until dusk on the defense night, when it rises as an `obstacle` actor on the town's side with 90 HP, a dome of magic over its 2 by 2 tiles. Two side by side close a road. Monsters strike it like anything else, and a heal that reaches it mends it. Unbroken ones sink back into their rings in the morning and rise again next time. It blocks the mage, but his shots fly over it |

Traps and wards work on any day, on any monster in the area they stand in, while the mage is there.

**In the mine.** Defenses can also be set down on a floor of [the mine](mine.md): an area whose `wards` is true takes them, and a `Placed` record with an `area` stands there and not in the town. There a barrier is up at once (`risesNow`) and can be taken back while it stands. As the mage goes on to another floor or leaves, whatever was not used is back in his pack (`packUp`): a trap or ward that has not fired and a barrier nobody has struck. The rest is gone, and so is a barrier that is broken through (`stepBroken`).

**No more nights.** Once the mage queen is gone `defense.over` is true and no night comes again (see [Supper in the square](the-supper.md)). The town takes no more defenses, and those still standing are packed up the same way.

**Mud moats.** The design's "spells react with wards" (`defense/moat.ts`). After the step's spells have gone off, `stepMoats` (called from `stepDefense`) reads this step's `spell-cast` events of the town's side that came down on a patch (`at`: a spray's, ring's or wall's) and its `shot-burst` events, and for each spell with an earth effect that reacts (Magma's earth is `react: false`, so not Magma) whose patch reaches within `MOAT.ground` (40 pixels) of a frost ward's middle, that ward's ground turns to mud: `Placed.mud` is set to `MOAT.steps` (20 s), or topped up by as much again to at most twice that, and `moat-made` is reported. Only the frost ward muddies (`muddies`). While a ward has mud, once a second (`MOAT.every`) every monster of the wild within `MOAT.reach` (56 pixels: its ground and about a tile round it) is made Muddy through `mire` in `states.ts` (Muddy from nothing or from Wet, a Burning one smothered, one already Muddy kept topped up to a full Muddy; a Baked one is left), in the ward's name; fire on it then Bakes it stuck as usual. Its own water pulse still slows but lands with `react: false` while it has mud, so it does not wash the mud off the monsters standing in it. The mud counts down whether or not the mage is in town, and when it runs out `mud` is deleted and `moat-dried` is reported. It is saved with the ward, and goes with it when it is spent or taken back. Every number is a placeholder. The scene holds the steady look `moat-mud` (a band of dark mud from the ward's ground out to the moat's edge, bubbling and glinting) on each ward with mud (`moatFx` in `defenseView.ts`), plays `moat-churn` and `moat-dry` as bursts and sounds.

```mermaid
flowchart LR
  cast["an earth spell of the town's side<br/>(spell-cast 'at' patch, or a bolt's shot-burst)"] --> near{"within MOAT.ground<br/>of a frost ward's middle?"}
  near -- yes --> mud["Placed.mud = 20 s (topped up, at most 40 s)<br/>moat-made"]
  mud --> tick["once a second: every wild monster<br/>within MOAT.reach: mire() makes it Muddy"]
  mud --> pulse["the ward's water pulse lands react: false<br/>(still slows)"]
  mud --> dry["counts down to 0: moat-dried"]
```

**The way to the inn.** Monsters of the night do not chase by line of sight; they follow a flow field. `buildField` runs Dijkstra outward from the inn's doorstep over half-tile cells (cells where a monster could not stand, or that have any of a [ledge](height.md) in them, are closed) and stores each cell's cost to the door and the next cell on the way there. The way keeps to the roads (Wes, 2026-12-23): a step down the middle of a road costs 1, nearer its edge up to 1.7, and off the road `DEFENSE.offRoad` (12), so a monster leaves the road only where there is none. The town has four gates and three roads into the square: the north and the west road join at the lane. Going through a raised barrier, or a pillar of a wall spell the mage raised in the town (`raisedBarriers`), costs forty more, once for each barrier crossed. So one barrier on a road is passed on the road's other side, and two side by side close the road: the monsters break through them, since the way round over the grass costs more. `wayToInn(world, x, y, over)` is the next cell (from a spot between cells, the nearest cell that has a way), and says when a barrier stands on it. With `over` (a flier in the air) it reads the field built with no barriers at all. `marchOn` does not walk from cell to cell but makes for the farthest of the next few cells that it can walk straight to (`ahead`), so monsters cut no corners and do not zigzag. The villagers on their way to the inn use `wayTo`, the shortest way, with no regard for roads. If its goal is so tight a spot that no cell there is open (a seat at the supper table), it ends in the open cells with a straight walk to it, and it can be asked to lead round somebody.

**The ways, shown beforehand.** `raidWays(world, gates)` walks each gate's way through the same field, with every barrier set down counted as raised, and gives its points `WAY_STEP` (4) pixels apart; it ends at the shield if one will stand over the inn. The points are kept until a barrier or the town changes. `drawRaidWays` (`scenes/raidWaysView.ts`) draws them in the town as red arrows on the ground that point and slide toward the inn. They are bold while the player has a defense in hand (any day once he can make them, for the gates of the next raid), faint for the rest of a defense day until the first wave walks in, and gone otherwise, in a cutscene too. During the night, with a defense in hand, they show the gates of the wave now on. Setting down, picking up or losing a barrier bends them at once. Fields are cached by the set of barriers standing and are never saved. `tests/defense.ts` walks every monster row alone from every gate and checks it reaches the inn's door.

```mermaid
flowchart LR
  idle["A marching monster with nobody to fight<br/>marchOn()"] --> near{"someone on the town's side<br/>within half its notice distance,<br/>with no raised barrier between (crosses)?"}
  near -- yes --> fight["fight them<br/>(gives up after 50 steps if it cannot get at them)"]
  near -- no --> door{"the inn's door in reach?"}
  door -- yes --> siege["strike the door<br/>(siege: times its siege)"]
  door -- no --> fly{"flying?<br/>(a dry Dusk Moth)"}
  fly -- yes --> over["wayToInn over: the field with no barriers,<br/>walk over walls and pillars"]
  fly -- no --> way["wayToInn"]
  way -- "open ground" --> walk["walk on along the road (ahead)<br/>(sidestep someone in the way)"]
  way -- "a barrier's cell" --> wall["strike that barrier<br/>(siege: times its siege)"]
```

A monster of the night does not turn aside for someone on the far side of a raised barrier or a wall spell's pillars: `crosses(from, to, wall)` says whether the straight line between two points runs through a barrier's ground, and `marchOn` passes over anyone that line from the monster runs through a barrier for (a flier, which goes over barriers, does not). It keeps to its road, and breaks the barrier if the barrier is on that road. A brain with `march` set gets these rules in `monsters.ts` in place of the leash and the walk home; the rest of the state machine (notice, approach, wind-up, strike, recover, stagger) is the same, so the mage can fight, dodge and interrupt them as in the forest. A chaser's dash at the door that other monsters stood in the way of still lands, so a crowd at the door all count.

### The shield over the inn

Once the spire of the finished tower is lit, the rune stones the player has charged raise a shield over the inn at dusk (see [Raising the tower](raising-the-tower.md)). It is an `obstacle` actor on the town's side like the door, with round feet (`Feet.round`): a circle of `DEFENSE.shieldRadius` round `INN_SHIELD`, with `DEFENSE.shieldPerStone` HP for each stone. `world.defense.night.shield` keeps what is left of it for the HUD.

```mermaid
flowchart LR
  dusk["night-started"] --> n{"stones charged?"}
  n -- "none" --> door["the monsters strike the door"]
  n -- "1 to 4" --> up["shield-raised<br/>125 HP a stone"]
  up --> blow["a monster strikes it"]
  blow --> sting["it takes the blow, and the striker<br/>gets shieldSting back"]
  blow --> under["the door and whoever is under it<br/>are not touched"]
  sting -- "at zero HP" --> broken["shield-broken"] --> door
  up -- "dawn" --> gone["it is let down"]
```

- The town's side walks and shoots through it; monsters do not get in (`canStand` passes a round obstacle over for its own team). A monster that is hit from under it does not turn on the mage.
- `marchOn` gives a marching monster the shield in place of the door while it stands. It is not a barrier (`isBarrier`): a flier strikes it too, and nobody walks round it.
- Each blow on it does `DEFENSE.shieldSting` damage to the monster that struck. Without the sting the shield only put off the end: the monsters gathered round it and broke the door sooner after.
- `ShieldView` (`scenes/shieldView.ts`) holds its dome of toon particles, with fewer hoops and a fainter skin as it wears down, and plays its opening, the ripple of a blow, its breaking and its going out at dawn. Its bar stands over the inn's in the night's panel, as long as its share of a full one.

All of its numbers are Claude's placeholders, measured with the week's bot in a scratch script on day 7's raid (2026-12-22). Of players who did not prepare, 0 of 8 held the inn without the shield and 5 of 6 with a full one. If nobody fights at all, the inn still falls. With the raid three rounds harder, 6 of 6 prepared players held with a full shield, and 5 of 6 without.

**The evening.** At 6 PM on a defense day the bell rings and `stepVillagers` hands the villagers over (`sheltering`): `stepShelter` walks each one by the shortest way (`wayTo`) to the inn's door and takes them off the map into `sheltered`. While the mage is not in the town they go in at once. The bed refuses sleep all that day (`nightAhead`); before 6 PM it offers a rest until the bell instead (see [The day loop](day-loop.md)).

**The night.** At 9 PM `beginNight` brings the mage to the town if he is elsewhere, puts anyone still outside into the inn, adds the inn's door as an `obstacle` actor on the town's side with 1000 HP (`DEFENSE.innHp`) just inside the doorway, and raises the barriers. `stepExits` lets nobody leave while a night is on. `stepNight` then sends the rows of the day's raid by the clock, which runs at the night's slower pace (see [The day loop](day-loop.md)): each row's monsters walk in one by one at its gate, 45 steps apart, at the row's share of their health (`WaveRow.hp`). When the raid's boss walks in, `night.boss` holds its id and `boss-arrived` is reported; when it is gone, `boss-fell`. The night is won when every wave has arrived and no monster it sent is left, or at 12:40 AM with the door still standing and the boss beaten. While the boss stands, the clock does not pass 12:39 (`clockHeld` in `defense/state.ts`, read by `stepTime`), so a boss cannot be waited out: the night goes on until it falls or the door does. It is lost the moment the door reaches zero HP. Four seconds after it is decided, `endNight` clears the night's actors, lets the living villagers out and calls `endDay`, so the next morning starts like any other (and is saved).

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

On screen (`scenes/defenseView.ts`): the trap's rune lies on the ground, the arrows of the raid's ways lie under the square a defense in hand would take, wards are sorted with the characters, a slowed monster wears frost, and on the night a panel at the top of the screen shows the inn's health bar and the wave (of `waveCount(day)`). On its day the clock says that monsters are coming: a skull beside the day, and the time in red from the bell (`day.ts`). On the night a tab at the panel's left (under it on a narrow screen) shows an arrow for each gate the wave now on comes by (the first wave's before it starts; `gate_n`, `gate_e`, `gate_s`, `gate_w` in the UI kit, north pointing up). While the boss stands, its bar hangs under the panel (`drawBossBar`): the horned skull (`icon_boss`), its name, its health, and at the right the gold chevrons (`mark_weak`) over the pip of the element it is weak to and the grey shield (`mark_resist`) over the pips of those it resists. The toasts start under all of it (`nightPanels`). A monster a boss calls rises in the `call-rise` burst instead of the gate's smoke; a boss walking in plays `boss-arrive` and kicks the screen, its slam or stomp landing plays `boss-slam`, its boulder breaking `boulder-break`, its fall `boss-fall`, its call `boss-call`; a Balm Toad's croak plays `mend-pulse` and each monster it mended `mend-motes` (`hitFeelView.ts`, `worldRecipes.ts`). The day summary has its own lines for a night held and a night lost. The sprites of the ward and the trap are laid out by `assets/defenses/defenses.json` and built by `scripts/defenseart.py`.

A barrier has no sprite and no model: it is toon particles (see [Spell effects](spells.md#spell-effects)), held by `BarrierView` (`defenseView.ts`, owned by the play scene as `barriers`). Once a step `step(world, particles)` holds the steady effect `dome-asleep` on each barrier set down and not yet raised (a faint dashed rune ring turning on the ground, a rune lifting off it now and then), and on each raised one `dome-wall-0`, `dome-wall-1` or `dome-wall-2` by how worn it is (HP above two thirds, above a third, below): a see-through blue dome with a brighter rim, a dashed rune ring at its foot, two hoops of light round it, runes drifting up, glints, and a blue light on the ground. Each stage of wear loses the highest hoop left and dims the dome. It remembers the barriers that stood last step, and one that is gone (broken through, or let down at dawn) plays the burst `dome-wall-fall-0`, `-1` or `-2`. `onEvents` notes `barrier-raised`. `defenseFx` plays the burst `barrier-rise` at `barrier-raised` (a ring running in along the ground, runes and glints flying up) and `barrier-break` at `barrier-broken` (a flash and shards of magic thrown out). `draw(v, actor, feel)` draws only a raised barrier's health bar, once it is hurt and its dome has opened, shifted by `HitFeelView.recoil(id)` (how far a blow has knocked something not drawn through `actor`, in whole pixels, and whether it flashes). Nothing of it is saved.

Decided by Wes (2026-12-15): the reward for winning (150 gold, 60 XP and 100 friendship points with every villager inside; the smaller reward of the first night is a placeholder, below), what losing costs (20 HP to each villager inside, so one already badly hurt dies, and a quarter of the mage's gold), and that a knockout on the night loses it: the moment the mage goes down the door is broken and the night is lost as above. He lies where he fell until the morning after, which settles him.

Placeholders, none of them decided: every cost, charge, radius and HP in `wards.ts` (only that the barrier dome is built of wood is decided, see [Wood cutting](wood-cutting.md)); which monsters come in which raid, how many, when and at which gates, the raids' order and how they grow each time round, where the four gates stand; every number of the raiders and the bosses (health, damage, `siege`, `mends`, the calls' caps, the boss's order of moves and its health on each night), which element each monster resists, `WEAK_BITE` and `GREAT_BITE`; the clock held for a boss; the bell at 6 PM, dusk at 9 PM and the end at 12:40 AM; the inn's 1000 HP; ten defenses at once; the 2 by 2 tile size of all three; the first night's smaller reward (60 gold and 30 XP, `DEFENSE.firstReward`, `nightReward`); the defenses unlocking on day 3, the day before the first night; resting until 6 PM filling health and mana; the mage being fetched to the town at dusk; the C key; what ground off the road and a barrier cost the march. Monsters appear at the gates in a puff of smoke; they do not walk in from off the map.

All of these numbers are Claude's picks, tuned against the week bot only (`npm run week`, seed 1, see [Verification tools](verification-tools.md)); no person has played these nights. Measured on 2026-12-23, with the monsters keeping to the roads: on day 4 (`first`), of eight bot players who prepare (`--hands` 0 to 7) all 8 hold the inn, with 959 to 1000 of the door's 1000 HP left, and so do all eight who do not (`--lazy`), with 800 to 940. On day 7 (`deep`) all 8 prepared players hold it with 806 to 945 left, and 7 of the 8 unprepared ones with 182 to 812 (5 of 8 just before that change). `briar` and `dusk` have only been played before that change and on day 7 as stand-ins (swapped in by a scratch script), not on their own days 10 and 13 by a player ten days in: `briar` held for 6 of 8 prepared players and 1 of 8 unprepared, `dusk` for 7 of 8 prepared and 4 of 8 unprepared. The bot's fights swing widely from one player to the next, so these say the nights are winnable and that preparing matters, not that they are balanced.

## The signs of the night

A defense day shows three signs of its night, each once. The rules only say when: `stepOmens` in `defense.ts` runs on every step of a day whose night is still to come and reports `night-omen` (the day, which night it is, and the omen) the first time each moment comes. `world.defense.omens` keeps the day and the omens shown so far, so a save made after one does not show it again. The play scene shows them (`gatePage` in `scenes/storyPages.ts` for the two at the gate), with words from the script that `omenCard(omen, day)` in `data/story.ts` picks: `card.omen-first` on the first night's morning and `card.omen` on every later one, and for the two looks at the gate the page of that day's raid, `card.scout-<raid id>` and `card.dusk-<raid id>` (`first`, `deep`, `briar`, `dusk`). Each dusk page says, in the story's words, what leads the raid and what hurts it.

```mermaid
flowchart TD
  wake["Morning, first step: night-omen morning<br/>a cutscene in the room he wakes in,<br/>read after the day's summary"] --> town["The first time he stands in the town before 6 PM:<br/>night-omen scout<br/>a cutscene: the camera goes to the east gate,<br/>scouts of the raid watch, then run off"]
  town --> rest["Optional: lie down at the bed,<br/>the clock jumps to 6 PM (rested)"]
  town --> bell["6 PM: bell-rang, the villagers go to the inn"]
  rest --> bell
  bell --> dusk["In town once the bell has rung: night-omen dusk<br/>a cutscene: the gate again, one of each kind<br/>of the raid waiting, its boss behind them"]
  dusk --> night["9 PM: night-started"]
```

- **Morning.** Reported on the day's first step. The play scene puts a cutscene with its lines under the day summary (`OverlayStack.pushUnder`), so it starts after the summary closes: the mage in his room, then the mat at the door, then him again.
- **Scout.** Reported the first time the mage is in the town and on his feet before 6 PM.
- **Dusk.** Reported once the bell has rung and the mage is in the town (he is brought there at 9 PM if he is elsewhere).

All three are cutscenes (see [Cutscenes](scenes.md#cutscenes)). At the gate the camera has a shot for each line: the scouts close by and then from further back as they run off east; at dusk low along the line of monsters, then the boss, then the gate from high up. The monsters seen there are stand-in actors made for the cutscene, drawn with the rest of the area and not in the World, gone when it closes. Who stands at the gate comes from the day's raid (`castOf(day)` less its boss, `bossOf(day)`): on the first night one scout, the raid's first kind (a Bramble Imp), and three monsters at dusk; on later nights three scouts of the raid's first two kinds, and six at dusk, its kinds in turn. At dusk the boss stands behind them. Where they stand, the timings and the shots are Claude's picks.
