# Hills and ledges

Areas can have ground that stands higher in some places than in others. An area's `heights` say how high, `src/game/height.ts` reads them, and the [HD stage](hd-stage.md) lifts the ground and everything on it. Four areas have them:

- **The tower's hill.** The tower stands on high ground that drops to the garden and the pond in a rocky ledge, the path climbs to its door by a slope, a second ledge runs along the back east of the tower, and the woods behind rise further.
- **The forest.** The path runs along a shelf. South of it a ledge drops to the grove, which the footpath goes down to, the pond lies in a hollow of it, the woods in the north-west stand on a ledge over the west glade, and the path climbs a long slope to the far clearing.
- **The beach.** The grass and the trees are on top of a bluff that the road comes down through. Dunes fall from its foot to the high-water line, and in the east it reaches out over the sand as the headland.
- **The town.** It steps down from the north. Behind the houses a ledge holds up a green shelf, which the path to the mountain climbs and which falls away to the forest road in the east. The square and the roads west and east lie below it. South of the square a second ledge drops to Tobin's farm, and the south road comes up through it; east of the road it gives way to one green slope from the square to the pond.

Every other area is flat, has no `heights`, and is drawn and played as if this page did not exist.

```mermaid
flowchart TD
  map["areas/hill.ts"] -- "terrace, swell, shape,<br/>level, sinkWater<br/>(areas/shaping.ts)" --> heights["area.heights<br/>map pixels, on an 8 pixel grid"]
  heights --> heightAt["heightAt(area, x, y)<br/>height.ts"]
  heights --> steepAt["steepAt, steepIn<br/>is this the face of a ledge?"]
  steepAt --> stand["canStand, standable (area.ts):<br/>nobody walks over it"]
  steepAt --> dig["canPlot (garden.ts), layOf (land.ts):<br/>nothing planted or dug in it"]
  steepAt --> save["loadSave (save.ts): whoever was<br/>saved there steps beside it, plots move"]
  heightAt --> cam["the play scene's camera,<br/>which rides up with the mage"]
  heightAt --> lie["Diorama.lie, when an area comes on"]
  lie --> rise["StageRise (engine/stageRise.ts):<br/>the ground as one mesh (hills.ts),<br/>kept for the last four areas"]
  rise --> lift["what stands at (x, y) is lifted:<br/>cards, models, shadows' holders, lamps, glows,<br/>grass, toon particles"]
```

## The rules

- **The heights.** `heights` is a grid of numbers, `RISE` (8) pixels apart, four squares to a tile, so a ledge can be a sharp step. Each is a height in map pixels above the lowest ground, which is 0. `heightAt(area, x, y)` gives the height of any point, evenly between the grid's points; past the edge of the map it stays what it is at the edge. They are part of the fixed map and never saved.
- **Play is still flat.** A place in the World is still an x and a y. Walking takes no longer uphill, a shot flies over a ledge as over level ground, and reach and hit boxes do not know of height.
- **But a ledge is a wall to feet.** Ground that rises `STEEP` (1.3) pixels or more for each pixel across the map is the face of a ledge. `canStand` and `standable` refuse it, so the mage, villagers, monsters and pushed or dodging bodies all go round by the slope, and anything that finds its way by those two does so by itself. A ledge is thinner than the half-tile cells of the town's [flow field](defense-night.md), so that closes every cell with any of a ledge in it. No garden plot, ditch or tall grass goes there either.
- **Older saves.** `offLedges` in `save.ts` runs on every load: whoever stands on what is now a ledge's face is put beside it (`roomNear`), and a garden plot there moves to the nearest open tile with what grows in it. So giving another area hills needs no new save version.

## Shaping a map

The tools in `src/game/areas/shaping.ts` work on an area as `stroke` and `blob` do, with places and sizes in tiles and heights in map pixels:

| Tool | What it makes |
| --- | --- |
| `terrace(area, inside, h, ramps)` | High ground with a ledge for its rim. `inside` says how far inside the rim a point is, so a rim can wander. Near a `Ramp` the ledge draws out into a slope: the way up |
| `swell(area, cx, cy, rx, ry, h)` | A round hill |
| `shape(area, f)` | Anything else: `f` gets each point and its height and gives the new one |
| `level(area, cx, cy, rx, ry, h)` | A flat place, for a building |
| `sinkWater(area, run, more)` | Last: brings the ground under water, and `run` tiles of its banks, down to 0. `more` names corner points that are water only at times: the beach gives it all that a thunderstorm's high water covers |

`tests/height.ts` holds every map with heights to the rules the stage counts on: water lies at 0 (it is drawn flat, with what stands round it upside down in it), and so does all that the tide ever covers; buildings stand level (in the town, whatever it has grown to); nothing stands on the face of a ledge; and ground never climbs toward the viewer so fast that it would hide who is behind it, so ledges face south, west or east and never north. `tests/forest.ts` checks that every exit, spawn and thing to use can still be walked to.

## On the stage

`HdView` hands `Diorama.lie` the area's heights when the area comes on. `StageRise` makes one mesh of them (`Hills`, `src/engine/hills.ts`), on the same grid and running on beyond the map's edges, and keeps those of the last four areas, each known by its `heights`: coming back into one, or the tide drawing the beach's ground again, makes no mesh. It takes the place of the ground plane in every pass that draws the ground. The stage's lit picture and the ink's draw it, and the front sheet when something is on it, so only the squares the screen can show are handed over (`Hills.show`, told by `StageCamera.seen` what lies under the corners of the screen, and further down where the ground is high enough to rise into view); a cutscene's shot, which may look from anywhere, gets the whole mesh. Everything else is still given to the stage by its place on the map and its height above the ground there, and each list of corners carries how high the ground stands under it (`QuadList.base`, `aBase` in the shaders). Since a point `H` up is drawn `H` rows higher (see [The camera](hd-stage.md#the-camera-and-the-games-pixels)), a hill shows its ground straight above where it would lie if it were flat. The heights under cards are whole pixels, as the camera's is, so nobody trembles walking up a slope.

- **A ledge's face.** Where the ground is steep, its shader draws rock (`assets/stage/bank.png`) in place of the ground's own picture, with the turf hanging ragged over the lip and a dark inked line along both edges. How far up the face a point is comes with the mesh, and so does how steep the face gets: where a ledge gives way to a slope, its rock runs out in a point. Only turf hangs, so on sand and earth the lip is nearly even.
- **Light.** Slopes take the sun and the lamps by which way they lean. A hill also keeps the sun off the ground behind it: `Hills.sun` works that out for each corner of the mesh that is drawn when the sun has moved, and for the others as they come into view. Only the squares with some shade at a corner are drawn into the shadows' picture, since the rest would leave it as it is.
- **Shadows.** The picture of the ground's shadows is made as if all ground were flat, and each point of the ground looks itself up in it by its place on the map (`FLAT_AT`, `SHADE_AT`), so shadows lie over hills by themselves. High ground is drawn further up the screen than its place in that picture, so the picture reaches further down than the screen does.
- **The effect sheets** (plots, rings, waves) lie on the hills as a cloth would.
- **Rain** makes no pools on a slope.

Stand-ins: the shapes and heights of all four areas are Claude's pick, and every ledge has the same rock face.
