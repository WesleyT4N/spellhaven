# The growing town

A new game starts with four huts where the homes are, a ruin for a tower and a hill gone wild, and the mage's own deeds and spells bring them back. Wes decided how on three cards (2026-12-21): a hut becomes a stone house by casting on it, the mage picks whose home is next from a list, and two travellers both come to stay, one after the other. When they start is his too (2026-12-22): the town has XP of its own, from finished jobs and won attacks, and its first home comes about day 8, its fourth about day 17, and each level brings a building, something new in the store and nicer streets. It has a folder of its own, `src/features/growing/` (see [Features](features.md)): in `rules/` the tables are `tables.ts`, the town's levels `levels.ts`, the step `town.ts`, what the town and the hill look like in each state `grown.ts`, and what the finished buildings do for the mage `boons.ts`; how it shows and sounds is `look/`, its dev tools `dev/`. Every number, who the travellers are and what each building does are Claude's placeholders.

Only a game started from New game grows (`beginTown`, through `newGame`). A bare World, and a save from before version 23, has `world.town.growing` false and keeps the finished town, tower and hill.

```mermaid
flowchart TD
  jobs["request-done, whoever asked<br/>1 town XP"] --> xp["town.xp"]
  nights["night-ended, won<br/>10 town XP"] --> xp
  xp -- "30, then 15 more each time (LEVEL_XP)" --> level["the town's next level<br/>town-level"]
  level -- "at once" --> goods["more in the store<br/>GOODS, shelf"]
  level -- "the next morning" --> streets["better streets<br/>STREETS, townNow"]
  level -- "a home is still a hut" --> load["a load of stone on the square<br/>stones-came"]
  load -- "interact: HomesOverlay" --> lay["Act lay: the hut comes down,<br/>its stones are laid (site-opened)"]
  lay -- "3 earth spells (COURSES)" --> walls["the walls rise a course at a time<br/>course-raised"]
  walls -- "1 wind spell" --> stone["the roof comes down<br/>building-raised"]
  level -- "every home is stone" --> two["Sela and Orrin wait on the square<br/>travellers-came"]
  two -- "interact: TravellersOverlay" --> wel["Act welcome: who builds first<br/>newcomer-settled, site-opened"]
  wel --> nwalls["raised the same way"]
  nwalls -- "it stands, and one more level" --> other["the other's stones are laid"] --> nwalls
  stone -- "the right spell" --> boon["awake until the next morning<br/>building-woke, town.boons"]
```

**The town's levels.** Every finished request, whoever asked, is worth 1 town XP, and every won defense night 10 (`TOWN_XP`); mining and exploring give none. The XP is only counted, never spent (`town.xp`). The town starts at level 1, level 2 takes 30 XP and each one after it 15 more, up to level 7 (`TOP_LEVEL`), and each level after the first brings one building: the four homes, then the two travellers' (`buildingsDue`). The numbers are set by the week's bot, played on to day 24: finishing the jobs it is asked for and winning its nights, it raises its homes on days 8, 11, 14 and 17, the bathhouse on day 20 and the way gate on day 23. A lost night puts it back by a few days.

**What else a level brings.** Something new in the store, for sale at once (`GOODS`), and better streets the next morning (`STREETS`): the streets go by the level the town woke up with (`streetLevel`), so nothing changes before the player's eyes.

| Level | In the store | In the streets |
| --- | --- | --- |
| 1 | What it always has | The stall patched and grey, the lamps on the lane and by the smithy dark |
| 2 | Honey cake | The stall mended |
| 3 | Ember trap, frost ward | Those two lamps lit |
| 4 | Healing and mana potion | The lane cobbled as far as Fen's, with a lamp |
| 5 | Barrier dome | The road to the smithy cobbled, with a lamp |
| 6 | Harvest feast | The road south and the farm's path cobbled, with two lamps, and the stall in blue and gold |
| 7 | Star tonic | Flowers round the square |

The honey cake, the harvest feast and the star tonic are the town's own (`TOWN_ITEMS`), sold nowhere else; the rest can also be made. The store reads them through `shelf` in `content.ts` (see [The store](store.md)), and shows what the next level brings at the foot of its list. A town that does not grow is finished, so its store sells them all. Cobbles cannot be dug, so each road stays dirt from its last house to the gate (`PAVED`), where a ditch can still be cut across it; a ditch that lies where cobbles come is gone in the morning.

While there is a building to come and no stones wait, the town's plans stand on the square where the load is set down (`town-plans`, in `townNow`).

**One building.** Each home, and each newcomer's building, is a `Site` in `world.town`: how it looks (`hut`, `laid`, `stone`; `away` or `waiting` for a newcomer without stones yet) and how many courses are up. `stepTown` runs right after the requests (`after`, from `featuresAfter`), so it sees which were finished in this step. It reads `effect-landed` for the mage's spells, and each building takes one spell a step. The travellers come, and the second one's stones are laid, only while the mage is out of town and no fight is on.

**What a finished building does.** The right spell on it wakes it for the rest of the day.

| Building | Whose | Woken by | What it gives |
| --- | --- | --- | --- |
| Inn | Maren | Fire | A feast: full health, and 20 friendship with everyone alive |
| Smithy | Isolde | Any element | Spells of that element do half again their damage |
| Farmhouse | Tobin | Water | Every garden plot is watered |
| Cottage | Old Fen | Earth | The mage takes 70 percent of a blow |
| Bathhouse, by the duck pond | Sela | Water, then fire, on its pool | A hot bath: full health and mana, and mana back twice as fast |
| Way gate, below the forest road | Orrin | Any element | A way out of town: fire to the hill, water to the beach, earth to the mountain, wind to the forest. Another element turns it |

The smithy, the cottage and the bath change the mage's numbers through `content.ts` (`dealt`, `taken`, `manaSteps`), so `effects.ts` and `mage.ts` do not name them.

**The hill.** Eight patches (`WILDS`) of rubble, weeds, brambles and a dry spring stand round the tower. One spell of a patch's element clears the whole patch for good: earth the rubble, wind the weeds, fire the brambles, water the spring, which fills the pond. Until then the lamps beside them are dark, the fence is broken and the flowers are missing.

**The tower's outside.** It follows how many of its floors stand (`TOWER_LOOKS`): a ruin, mended with the home, its upper floor open to the sky with the workshop, and the finished tower with the top floor. Between them the roof stands as high as the layers done (`roofShift` in `areas/floors.ts`), with the upgrade pieces that hang on it. How the floors are raised is in [Raising the tower](raising-the-tower.md).

**On the maps.** The town and the hill are the game's own areas, and the feature says how they stand (`areaIn` in its `content.ts`: `townHere`, `hillHere`). `builtArea(world, id)` in `here.ts` gives that, and `areaIn` lays the furniture, the tide and the trail over it. Every state gives one `Area` object, kept, because the scene and the walkers compare areas by identity. A home keeps its prop id and its door in every state, so routes, signs and the raids' walk to the inn go on working. `areaOf` still gives the finished town: code that asks for a building's size, look or exit has to ask `builtArea` or `areaIn`. When a building goes up, whoever would stand in its wall is set down beside it (`clearGround`) and the ground it takes is cleared of ditches and ash (`clearLand`, see [The living ground](land.md)).

**How it shows.** `GrowingView` (`look/view.ts`) plays the change between two states: a course stretched up out of the last one, the roof hanging on the wind and dropping, with its thud as it lands. It draws the marks: over a building site the rune it waits for and a stone for each course, over a wild patch or a sleeping building near the mage the runes that work on it. The town's level is on no part of the play screen, and over no building, where a bar would read as that building's health: it is along the foot of the list of homes, with what the next level brings as icons and what a job and a won night add, which the load of stone and the plans both open, and on the page between two days with what the day added (`dayGrowth` in `look/level.ts`, through `grew`). The lists are `look/homes.ts` and `look/travellers.ts`; both only ask (`lay`, `welcome`), and the rules decide. The travellers are props, not villagers: they have no routes, friendship or requests, stand where they are, and say one line over their heads.

**What the town says about it.** A raised building and a newcomer are remembered as deeds (`raised-building`, `newcomer-settled`), so villagers pass the news on (see [The town's memory and gossip](memory.md)). The lines are `growth.*` in the [script](script.md).

**To try it.** The snapshots `town-level` (one job short of the town's first level, before Maren's cold hearth), `town-store` (at the stall of a level 4 town, with gold), `town-streets` (the finished town's square before dusk), `growing-town` (a load of stone waiting), `growing-bath` (the bathhouse up, the gate's stones laid) and `growing-gate` (everything built), and the script commands `grow`, `townxp`, `townlevel`, `lay`, `build`, `welcome` and `unwild` (see [Playtest menus](playtest-tools.md) and [Verification tools](verification-tools.md)). The week's bot raises homes as it goes (`dev/errands.ts`).

**Stand-ins.** The sounds are existing files played at other speeds. The travellers have one still picture each, with no idle, walk or talk clip. The huts, stone houses and the tower's lower looks are repainted from the finished buildings by `scripts/growthart.py`, which also draws the town's plans. The prices of the store's new goods and what each level does to the streets are placeholders.
