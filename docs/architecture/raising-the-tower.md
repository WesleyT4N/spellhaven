# Raising the tower

A new game's tower is a ruin, inside and out, and the mage raises its three floors one after the other with his own spells. Wes decided how on cards (2026-12-21): three floors, each earned by some of everything (mining, a raid won, jobs for the villagers), and raised with spells. It has a folder of its own, `src/features/raising/` (see [Features](features.md)): in `rules/` the tables are `tables.ts`, the step `raise.ts`, what stands on the hill and in the ruin `stands.ts`, how far it has come `reading.ts`, and what the next floor still takes `needs.ts`; how it shows and sounds is `look/`, its dev tools `dev/`. Every price, the stones, their elements and how long they burn are Claude's placeholders.

Only a game started from New game has the ruin (`beginFloors`, through `newGame`). A bare World, and a save from before the ruin existed, has `world.floors.ruined` false: its tower stands, and its top floor opens with the other five [upgrades](tower-upgrades.md).

| Floor | Takes | Layers | What it opens |
| --- | --- | --- | --- |
| Home (`tower`) | The fallen rubble by the door cleared, with an earth spell | 1 | The room is whole, and the stew pot, crystal, rack and rune door can be ordered |
| Workshop (`tower-workshop`) | 60 stone, 15 ore, 1 boss heart, and 6 requests finished | 2 | The stairs up to the workshop, where the alchemy bench now stands, and the copper still can be ordered |
| Top floor (`tower-top`) | 12 deepstone, 2 boss hearts, and 14 requests finished | 3 | The stairs up from the workshop, and the stormglass can be ordered |

```mermaid
flowchart TD
  rubble["the rubble by the door is cleared<br/>patch-cleared"] --> wake
  plans["interact at the plans: PlansOverlay"] -- "Act stock, with everything" --> give["the materials are taken<br/>floor-stocked"] --> wake
  wake["the four rune stones wake<br/>stones-woke"] --> asks["each asks for one element"]
  asks -- "a spell of it lands" --> lit["the stone burns for 20 seconds<br/>stone-lit"]
  lit -- "20 seconds go by" --> out["it goes out<br/>stone-out"] --> asks
  lit -- "all four burn at once" --> layer["a layer comes up and stays<br/>layer-raised"]
  layer -- "layers left" --> turn["the elements change places"] --> asks
  layer -- "the last one" --> floor["the floor stands<br/>floor-raised"]
```

**The light and the shield.** Wes decided (cards, 2026-12-21 and 2026-12-22) that finishing the tower gives the town a shield, and that the player charges it with spells. With the three floors up, every [upgrade](tower-upgrades.md) built and the seal below the mine mended (the last of [the last mage's trail](trail.md)), the stones wake once more (`lightReady`), and all four burning at once light the spire for good. From then on they feed the shield over the inn. A spell of the element a stone asks for charges it, and it stays charged until a raid begins. Each one charged at that moment is a quarter of the shield (`shieldAhead`), and none means no shield that night. The raid puts them all out, and they ask for other elements the next time. What the shield does is in [The defense night](defense-night.md#the-shield-over-the-inn). A game whose tower never was a ruin gets its stones when the light is ready. Once the attacks are over the stones are gone from the hill: they are the lanterns of [supper in the square](the-supper.md).

```mermaid
flowchart TD
  whole["three floors, every upgrade,<br/>the old seal mended"] --> ready["the stones wake for the spire<br/>light-ready"]
  ready -- "all four burn at once" --> lit["the spire is lit for good<br/>spire-lit, all four charged"]
  lit --> dusk["a raid begins: night-started"]
  dusk --> shield["the shield opens,<br/>a quarter of it for each stone charged"]
  dusk --> dark["the stones go dark<br/>and ask for other elements"]
  dark -- "a spell of the element lands" --> charged["that stone is charged<br/>stone-charged"]
  charged --> dusk
  dark -- "the morning of a raid,<br/>one or more still dark" --> low["a note says so<br/>shield-low"]
```

**The state.** `world.floors` holds how many floors stand (`up`), the layers done of the next, whether it has been given its materials (`stocked`), the step each stone burns until (`lit`), the requests finished since the game began (`jobs`, only counted, never spent), whether the light burns (`light`) and which stones are charged (`charge`). `stepFloors` runs after the growing town's step (`after`, from `featuresAfter`), so it sees the requests finished, the patches cleared and the spells landed in this step.

**The stones.** Four stand round the tower, in sight of one another but too far apart for one spell to reach two. `ASKS` says which element each wants on each layer: all four elements every time, and never the same one twice running on a stone. A spell on a stone that burns lights it afresh.

**The plans' screen.** `PlansOverlay` (`look/plans.ts`) shows the tower as it stands, faint, beside the tower with the floor on it, and a row for each thing the floor takes: its icon, its name, how much of it he has, and a tick once that is enough. One row is picked, at first the first with something missing, and under the list a line says how to get it (`raise.how.*` in the script). With nothing missing the line says what comes next, the four stones. The Build button is always there, faint until he has it all; pressed too early, it picks the first thing missing.

**Which floors stand.** `floorOpen(world, floor)` in `src/game/areas/floors.ts` is the one question the rest of the game asks: `areaIn` leaves out the stairs, the exit and whatever else names a `floor` that does not stand, and an upgrade with a `floor` cannot be ordered before it. When a floor is raised, `clearStairs` moves furniture out of the way of what comes with it.

**The bench goes up.** The home's alchemy bench is there only until the workshop stands (`until` on the prop), and the workshop has one of its own (`workbench`). `benchAt(world)` in `floors.ts` says which of the two is his, for the story's marker and the bot. What is brewing is kept in the World and not on the bench, so a brew goes up with it. In a World whose tower is no ruin the workshop stands, so an older save finds its bench and its copper still upstairs. The room is described in [Areas](areas.md).

**Boss hearts and deepstone.** Every leader of a raid drops a boss heart. An item marked `keep` in its row, as the heart is, is never swept away with the day's other [drops](drops.md): left on the ground, it is in the bag the next morning. Deepstone is a rock of the mine's deep band, from floor 6 on (see [The mine](mine.md)), and takes four chips.

**The ruin inside.** The room keeps its bed, bench and doormat. The rest of its furniture, the fire and the stairs are gone, and rubble and weeds lie about. The sky shows through a hole in the back wall by the same hours as the windows (`towerView.ts`), daylight comes in through it, and what is heard is the weather outside rather than the hearth.

**How it shows.** `RaisingView` (`look/view.ts`) draws the tower between two of its looks out of the models of both: the home's wall grows whole and a roof comes down on it, the workshop's wall rises under that roof, which rides up on it, and the top floor's spire comes up out of the battlements. The camera looks up at the tower while a layer rises and then goes back to the mage (`gaze`), and the layer lands with a thud. Over each stone that is awake hangs the rune it asks for, or what is left of its light. When the spire is lit, a light climbs from each stone to its tip and catches there while the camera looks up (`LOOK_UP`), and each stone charged later sends one up too. The light burns on the tip by day and night. After dark its beam sweeps slowly over the ground in every area under the sky (`shine`): three pools of light in a line from the tower on the hill, and from a point far to the north anywhere else. At the top of the screen a small tab (`drawCharge` in `scenes/shieldView.ts`) shows the shield's sign and a mark for each stone, on the day of a raid and whenever he is on the hill. From outside, the tower's looks between layers are in [The growing town](growing-town.md).

**To try it.** The snapshots `tower-ruin`, `tower-plans` (some of what the workshop takes), `tower-workshop` (all of it), `workshop` (inside the room), `tower-top`, `spire`, `shield-charge` and `raid-shield`, and the script commands `ruin`, `floors`, `helped`, `stock` and `light` (see [Playtest menus](playtest-tools.md) and [Verification tools](verification-tools.md)). The week's bot raises the home on its second morning, and charges the stones if the spire is lit.

**Stand-ins.** The room, the hole's sky, the stones, the plans and the two item icons are drawn by `scripts/raisingart.py`, not in PixelLab. The sounds are existing files played at other speeds. The workshop has no upgrade of its own but the copper still, and its worktable, jars, crates and stove cannot be used.
