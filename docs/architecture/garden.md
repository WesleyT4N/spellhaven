# The garden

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

- **Where a plot can go.** `canPlot(area, tx, ty)`: the area is in `GARDEN_AREAS` (only the hill), all four corners of the tile are grass, no prop stands on it or blocks any of it, no exit crosses it, and no part of it is the face of a ledge (see [Hills and ledges](height.md)). A plot is ground, not a prop: it blocks nothing, and once made it stays (there is no way to clear one). At most `MAX_PLOTS` (12) exist at once.
- **Spells on the ground.** `stepGarden` reads the `spell-cast` events of the step (see [Spells and the effect pipeline](spells.md)), so the garden needs nothing from the spell code but `at`, which only sprays and rings carry. The tiles a spell covers are the one under the middle of its circle and every tile whose middle is inside it, so a wide spell (Overgrowth, Downpour) reaches several. Any of these spells with an `earth` effect makes plots (Sprout, Overgrowth, Sandstorm) and any with a `water` effect waters (Sprinkle, Downpour, Steam, Mist). A bolt does nothing here. Watering twice in a day changes nothing.
- **Sowing.** `reachTarget` reaches a plot by its middle, like a prop, and the interact event carries a `tile` target with the use `plot`. At an empty plot the seed sown is the one in his hand if he holds one, otherwise the first kind in the crop table he carries (`seedToSow`). Seeds are items with `hold: 'sow'`; the action key does nothing with one. A seed goes on the hotbar from the pack screen, dragged onto a slot like food (`placeOnBar`, or `toggleBar` by key; `tidyBar` empties the slot again when the seeds run out).
- **Growing.** Nothing ticks. Like a gathering spot, the garden compares `garden.day` with the calendar, so whatever moves `world.time.day` grows it. However many days go by at once, a crop grows at most one day, for the day before. A dry day is a day it stands still; nothing dies.
- **Water and earth together** (the spell crafting design's crops, 2026-12-18). An earth spell that lands on a sown plot already watered today grows it a day there and then (`plot-fed`, with the `crop-grow` burst and sound), on top of the morning's growth, at most once a day for each plot (`Plot.fed` holds the day) and never past ripe. A dry plot or an empty one is not fed. No named spell carries both water and earth (water and earth make Heal), so it takes a water spell and then an earth one.
- **Harvesting.** At a ripe crop the interact key spills `min` to `max` of its item (from `world.rng`) on the ground beside the plot, away from the mage, and empties the plot for the next seed. The pieces fly to him as for gathering (see [Drops](drops.md)).
- **The use hint.** `useHint` says `sow` or `harvest` at a plot where the key would do that, and the touch screen's big button reads Sow or Pick. Where the key would do nothing it gives no hint, and a press reports `plot-refused`; `toasts.ts` shows the script's `garden.seeds`, `garden.dry` or `garden.growing` (and `garden.full` for an earth spell with no room left).

How it looks is `src/scenes/gardenView.ts`, which reads the World and holds no state. `drawPlots` lays each plot's soil on the HD stage's `lit` sheet, on the ground and under the shadows: a cell of `props/plot-soil.png`, or of `plot-soil-wet.png` while it is watered today. Each sheet holds sixteen 32px cells, one for each way a tile's neighbours can be soil too: `soilJoins` (in `game/garden.ts`) gives the cell, adding 1, 2, 4 and 8 for soil to the north, east, south and west. A side with soil beside it runs to the cell's edge, so plots side by side make one bed; an open side has a ragged lip and stray crumbs, and corners between two open sides are rounded. It lays Tobin's six plots in town the same way: they are props of `areas/town.ts` (two rows of three on the tile grid, with the path between them where he stands), so a request can water them, but their sprites are this same soil, whose shape is `ground` (see [Shapes and models](hd-stage.md#shapes-and-models)), so they look exactly like the mage's own. Each has a prop of turnips on it (`plants/turnips.png`, a card), placed where a crop stands on a garden plot. `cropProps` turns what grows on each plot into a prop of its own (32 by 32, standing a little below the plot's middle), the crop row's picture for the days it has grown: the sown mound of its seed (`plants/herb-sown.png`, a mound of tilled earth with a two-leaf sprout, or `plants/shroom-sown.png`, a mound flecked with red spores), then the gathering spots' own pictures, with young redcaps between for the redcap. They stand on the stage with the other props, so the mage walks behind a crop and it throws a shadow; the sown mounds stand too (their shape is `card`), a wide mound of earth across most of the plot. No crop shares a picture with another. Sowing a seed plays `sow` and harvesting a crop plays `gather` (the pieces then play their own landing and catching sounds). Making a plot and watering one have no sound of their own beyond the spell's.

Placeholders, chosen by Claude: the twelve plots, only the hill taking plots, the days (herbs 2, redcaps 3), the yields (2 or 3 herbs, 2 redcaps), the seed prices (3 and 4 gold, selling for 1 and 2), having no way to clear a plot, the mage having no sowing or harvesting clip (no clip plays for either), the soil, the sown mounds, the young redcaps and the seed icons, and the four lines.
