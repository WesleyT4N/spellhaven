# The World and the step

`src/game/world.ts`. The `World` is everything that changes during play, as plain data: numbers, strings, arrays and plain objects, with no classes, no `Infinity` and no references between parts. `JSON.stringify(world)` is therefore a complete save (see [Saves](saves.md)), and a loaded copy plays on exactly as the original would. The property tests check this at random moments of random games.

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
| `memory` | What the town remembers: the last happenings, all-time counts of each deed, what each villager knows and from whom, who is out telling news, and what has been asked because of what. `gossips`, true in a new game, says whether news is passed on (see [The town's memory and gossip](memory.md)) | `memory.ts`, `gossip.ts` |
| `town` | The growing town: whether it grows in this game, each home and each newcomer's building, its town XP, with what today and yesterday added, the buildings awake today, the bathhouse's pool, where the way gate leads and the hill's cleared patches (see [The growing town](growing-town.md)) | `features/growing/rules/town.ts` |
| `requests` | The day requests last saw, and per request that has opened: its status, whether the mage took it, a count for each thing it asks for, the day it opened and ended, and whether its villager has said their piece. Also the deeds done, and whether the villagers post daily jobs (`dailyJobs`, true in a new game) (see [Requests](requests.md)) | `requests.ts` |
| `tower` | The brew on the bench (recipe, the game minute it began and the one it is ready, whether it is ready), the two quick slots, the furniture's layout: where each piece of the tower's furniture the player has moved now stands, and which way it faces (`layout`), and the piece floating in front of the mage, if any, and which way it is turned (`held`); and the tower upgrades (`upgrades`: the ids built, in order, and the one on order with the day it was ordered) | `tower.ts`, `alchemy.ts`, `furniture.ts`, `upgrades.ts` |
| `garden` | The plots made so far, by `area:tx,ty` (each with its crop, the days it has grown, whether it is watered today and the day earth last fed it), and the day the plots were last brought up to | `garden.ts` |
| `story` | Whether the story runs at all (`guided`), the current beat, the mage's name, the town's name and whether the mage has given it, the walk into town still to go, the villager leading the way, the later beats that are over, and the week's tally (monsters beaten, gold earned) | `story.ts` |
| `defense` | The defenses standing in the town, the night in progress (wave, monsters out, the inn's health), the villagers inside the inn, the last night's result, and the signs of the night already shown today (`omens`) | `defense.ts` |
| `drops` | Every piece of a drop lying on the ground or flying to the mage, in whatever area it fell (`list`: its item and count, where it is and how high, its speed, steps since it popped out, bounces so far and steps it has been flying), and the next piece's id (`next`) (see [Drops](drops.md)) | `drops.ts` |
| `crossing` | Steps left of the mage's walk through an exit (its stairs and the closing circle), 0 when he is not on his way through one (see [The crossing and its circle](areas.md#the-crossing-and-its-circle)) | `world.ts` |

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
  ls --> we["stepWeather<br/>a new day's sky, spells into the stormglass,<br/>rain on plots and fires, lightning"]
  we --> la["stepLand<br/>the ground: spells light, wet, dig and blow on it,<br/>fire spreads through tall grass, water runs along ditches"]
  la --> td["stepTide<br/>Earth walls on the beach's tide ground set as banks,<br/>banks the sea has left come down,<br/>walkers and drops moved up out of the sea"]
  td --> hb["stepHotbar<br/>a hotbar slot taken in hand,<br/>food or a potion in hand eaten or drunk"]
  hb --> df["stepDefense<br/>day 3 unlocks defenses, the signs of the night,<br/>making, placing (the action key with a defense in hand) and taking back, traps and wards fire,<br/>the bell and the walk to the inn, dusk, the raid's waves and its boss, the night's end"]
  df --> rm["stepRemarks<br/>a villager a spell just soaked or muddied says so"]
  rm --> go["stepGossip<br/>a villager with news walks over and tells it;<br/>one with a use for it asks"]
  go --> v["stepVillagers<br/>deaths, the morning's rest, walking their routes"]
  v --> fo["stepFoes<br/>the monsters a feature steps itself:<br/>the mage queen in her hall"]
  fo --> n["stepMonsters: think, move, strike, read the hits"]
  n --> x["stepInteract<br/>what the interact key reached"]
  x --> k["stepTalk (talk.ts)<br/>a villager it reached says a line"]
  k --> g["stepGather<br/>picks the gathering spot interact reached<br/>(its item is spilled on the ground)"]
  g --> gd["stepGarden<br/>a new morning grows what was watered, earth and water spells<br/>on the ground, sowing and harvesting at the plot interact reached"]
  gd --> ls["stepLessons<br/>fire that landed on the rune stone burns its brambles off;<br/>using the bare stone teaches Wall"]
  ls --> ft["stepFeatures<br/>wind spells cut the forest's trees and fell them,<br/>earth spells break the mine's rocks, and the rest of src/features/"]
  ft --> dr["stepDrops<br/>a new day sweeps the ground; pieces in this area fall,<br/>bounce and settle; settled ones near him fly to him,<br/>and the ones that reach him go into the bag"]
  dr --> mi["stepMischief<br/>magic on the town's own things"]
  mi --> rq["stepRequests<br/>new day: requests open and run out. Count this step's events,<br/>spoil, finish and pay"]
  rq --> fa["featuresAfter<br/>the growing town: stones for finished requests,<br/>walls, roofs and buildings the spells woke"]
  fa --> me["stepMemory, exclaim<br/>what the town will remember of this step,<br/>and the nearest who saw it calls out"]
  me --> q["stepTower: an upgrade ordered on an earlier day is built,<br/>the floating spell (stepFurniture, with the keys as asked),<br/>a brew comes ready, the bench hands over a potion,<br/>what a menu asked for (intent.act), a quick slot pressed<br/>storyAfter: this step's events end the current beat"]
  q --> e["stepExits<br/>on an exit: start a crossing"]
  e --> tb["tidyBar<br/>the hotbar follows what the bag now holds"]
  tb --> d["remove actors at zero HP"]
  d --> out["events for this step"]
```

On a frozen step `world.step` still counts up but nothing else changes; `liveSteps(world)` is the number of steps really played. The steps of a crossing count as frozen too: `stepCrossing`, the first thing `stepWorld` does, holds the whole world still while `world.crossing` runs down, and presses made meanwhile are dropped, not kept as a hit pause keeps them. Only the area the mage is in is stepped. Rules must use the World's own random numbers (`rand(world.rng)`) and never `Math.random` or the time of day, so the same seed and the same presses always give the same game.
