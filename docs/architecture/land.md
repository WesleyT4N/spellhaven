# The living ground

Picked by Wes (2026-12-21): fire and water that spread. Tall dry grass burns and lets fire run through it, earth spells dig ditches, and water finds its own way along them. `src/game/land.ts` holds the rules and `src/game/data/land.ts` the patches of tall grass and every number. Nothing in the rules knows what a ditch or a fire is for: a ditch that reaches Tobin's plots waters them, a fire that reaches a bale of hay lights it, and a burned or wet strip stops the next fire, all by the same few rules.

- **Cells.** The ground of the town and the forest (`LAND_AREAS`) is cut into cells of 16 pixels, half a tile. `world.land.areas` holds only what has happened to a cell, by its number, in five tables (`AreaLand`): `fire` (steps of burning left), `ash` (the day it burned), `ditch` (how much water stands in it, 0 when dry), `damp` (the step it is dry again) and `bloom` (the step its flowers came up). What an area's ground can do is worked out once for each state of its map (`layOf`; the growing town's buildings take ground as they go up): which cells grow tall grass (inside a patch of `TALL_GRASS`, on open grass), which can be dug (not paving, planks or rock, not under a prop, not on the way out) and which are open water.
- **What spells do.** `stepLand` reads the step's `spell-cast` and `shot-burst` events and the shots in flight. Fire lights tall grass. Water puts fire out, fills a ditch, keeps ground from burning for 25 seconds, and on ash brings up flowers that creep into the ash beside it. Earth digs: a Bolt ploughs a furrow under itself as it flies, a Spray a trench straight ahead, a Ring a moat round the mage. A Spray or Ring of earth over a ditch that is already whole fills it in, and so does an earth Wall raised on one. Wind throws the flames it passes over four cells ahead and leaves a breeze for four seconds that carries the fire its way and holds it back upwind. A Bolt also lights, wets or blows on what it flies over. An element marked `react: false` (Steam's fire, Magma's earth) does nothing to the ground.
- **Fire.** A cell burns for 2.6 seconds. Ten times a second it may light the cells beside it, by the World's own random numbers; damp ground, ash, ditches and open ground stop it. As a cell catches, whatever `catches` close by is lit too, and a burning bale or a Burning monster lights the grass it touches. No fire hurts the mage or a villager. It burns nothing overnight: the morning finds only ash.
- **Water.** Each ditch cell holds one less than the fullest beside it, with open water as the full `LAND.full`, so it runs out from a pond up to 60 cells. A standing pillar of any wall dams it. Cut off, it drains; what a spell pours into a ditch with no pond sinks away in about 30 seconds. Water beside one of Tobin's plots waters it.
- **Monsters.** A monster that does not resist fire will not walk into flames (`balksAt`), one standing in them is scorched and set Burning, and a ditch of water slows it (`footing`) and leaves it Wet.
- **Growing back.** Ash is tall grass again after three days (`LAND.regrow`). Ditches stay until they are filled in, up to 500 cells an area. When a building of the growing town goes up, `clearLand` clears what was dug, burning or burned under it, and rakes over the dry furrows the mage's earth spells left within 150 pixels of its door; a ditch with water in it stays.

```mermaid
flowchart TD
  ev["The step's spell-cast and shot-burst events,<br/>and the shots in flight"] --> rs["readSpells"]
  rs -- "fire" --> light["light<br/>a cell of tall grass burns (land-lit)"]
  rs -- "water" --> wet["wet<br/>fire out (land-doused), ditch filled (land-flowed),<br/>flowers on ash (land-bloomed), ground damp"]
  rs -- "earth" --> dig["dig, fill<br/>ditches (land-dug, land-filled)"]
  rs -- "wind" --> blow["blow<br/>flames thrown ahead, world.land.breeze"]
  light --> land[("world.land.areas<br/>fire, ash, ditch, damp, bloom")]
  wet --> land
  dig --> land
  blow --> land
  land --> sf["stepFire<br/>spreads downwind, burns down to ash,<br/>lights props that catch"]
  land --> sw["stepWater<br/>runs from ponds along ditches,<br/>round no standing wall, waters plots"]
  land --> ft["stepFeet<br/>monsters scorched or soaked"]
  land -. "balksAt, footing" .-> mon["monsters.ts"]
  day["a new day"] --> gb["growBack<br/>fires out, old ash is grass again"] --> land
  land --> look["LandGround, LandView (scenes/landView.ts)"]
```

**For another system.** `light` and `wet` act on one cell and take a `quiet` flag for what should make no sound; `landCell` gives a point's cell. `stepLand` takes a wind over the whole area in tiles a second, none unless it is given.

**Looks.** `LandGround` keeps what has burned, been dug or flowered as pictures of 8 by 8 cells, from the sheet `assets/tiles/land.png`, and paints again only the cells that changed; the running water is drawn over them. They go on the stage's lit sheet. `LandView` stands the tall grass on the stage as instanced blades (`TallGrass` in `engine/tallGrass.ts`, two draws for a whole meadow) that sway, part round the mage's feet, lie over in a breeze, char from the tip down and grow back green; and draws the flames, sparks and smoke as toon shapes, with at most five real lights among them. While a fire burns, the grass is planted again every 5 steps, and each burning cell asks about the eight round it every `LAND.tick`: both look the area's `tallMask` up once and pass it on to `tallAt`, since asking which area stands here (`builtArea`) for every cell was most of what a big fire cost. The straw under the grass is painted into the kept picture of the ground (`drawStraw`).

**Sound.** Each event has its own sound (see [Sound](sound.md)), and burning grass within earshot is an ambience, `grass-fire`, louder the more of it there is and the nearer.

To try it: the snapshots `meadow`, `wildfire` and `raid-meadow` (see [Playtest menus](playtest-tools.md)), and the script commands `teach` (every shape and both rune slots) and `regrow` (the ground as new).

Placeholders, all Claude's picks: every number in `LAND`, where the tall grass grows, Tobin's duck pond (dug west of his field so a ditch has somewhere to start), the look of it all and its sounds.
