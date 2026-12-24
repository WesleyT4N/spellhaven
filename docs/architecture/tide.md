# The tide

Decided by Wes (2026-12-18): the sea on the beach comes in and goes out once a day (out each morning, in by the evening); low water uncovers finds, the extra seashells out on the flats, reachable only while the sea is out; and an Earth Wall in the water's way hardens into a sandbank that holds the sea back until it goes out again. `src/game/areas/sea.ts` is the ground side and `src/game/tide.ts` the steps. Nothing about the tide is saved: it is worked out from the clock and the pillars standing.

- **Heights.** An area with a tide has `Area.sea`, one height per corner point, built once when its map is made (`seaHeights`): 0 for the sea itself (water joined side by side to the bottom edge of the map, `seaCorners`), the distance in tiles from that sea for sand, and `NEVER` for everything else (grass, the road, the tide pool), which the tide never covers. The beach's map then lowers some of it by hand: `carve` cuts the creek and `hollow` scoops out the net flat, so the sea reaches the flat, far up the beach, only through the creek's narrow neck (`CREEK_NECK`, `NET_FLAT` in `areas/beach.ts`).
- **Level.** `tideLevel(minutes)` rises from `LOW_LEVEL` at `LOW_TIDE` (6 AM, the day's start) to `HIGH_LEVEL` at `HIGH_TIDE` (7 PM) along half a wave, slow at each end, and goes back down the same way after (`tideFalling`).
- **What it covers.** `covered(area, level, dams)` spreads from the sea's corners over every sand corner lower than the level that it reaches through others like it, side by side. The corners within `DAM_REACH` of a standing pillar of a wall with Earth among its runes (`holdsWater`, `damsOf`) are dams it cannot cross. So an Earth wall across the creek's neck keeps the flat behind it dry.
- **The area as this World has it.** `here.ts`'s `areaIn` hands an area with `sea` to `tideArea`, which gives the fixed area with the covered corners turned to water and without the gathering spots under them. It is kept by which corners are wet (`withSea`, see [The area as it stands now](areas.md#the-area-as-it-stands-now)), so the same tide gives the same `Area` and the ground is not drawn again; and per World by how far up the sand the sea has come (`tideMark`, the count of sand heights under the level) and the Earth pillars standing, so the corners are worked out again only when the sea's reach moves or a pillar changes. Walking, standing, reaching, drops, spells and drawing all read the area through `areaIn`, so they see the sea where it is without knowing about the tide: the water blocks feet, a covered shell is neither drawn nor reached, and the shore tiles and their waves follow the water's edge. `sea.ts` sits under `areas/` because `here.ts` may import only the maps and tables (`tests/layers.ts`).
- **The step.** `stepTide`, right after `stepStates`, on the beach: an Earth wall raised there this step (`wall-raised`) of which any pillar holds ground the tide reaches (the lowest corner within `DAM_REACH`, `lowestAt`, under `HIGH_LEVEL`, unless the sea is already going back down past it) sets as a sandbank, all of its pillars: their state becomes `BANKED` (`actors.ts`), `stepWalls` leaves them standing past `WALL_STEPS`, and each reports `wall-banked`. A whole bank comes down (`wall-fell`) once the tide is falling and its level is under the lowest ground any of its pillars holds. Then anyone in the water (the mage when he is there, and every walker of the beach) and every drop lying in it is moved to the nearest dry spot (`dryNear`, wider rings than `roomNear`'s, since the dev tools can move the clock on hours at once).
- **Isolde's nets.** The daily job `daily-nets` (see [Daily jobs](requests.md#daily-jobs)) has the request goal kind `tide` (`{ kind: 'tide', prop }`): its prop must stay dry until the tide turns. `stepTideGoals` in `requests.ts` reads it every step wherever the mage is: the sea over the prop (`underTide`) fails the job as spoiled (the nets go to stage 2, tangled), and the tide turning (`tideTurns`, the first step of `HIGH_TIDE`) with the prop dry finishes it. Nothing is reported for the turn itself, so a day left alone has no events. The job is only offered to a mage who knows the Wall shape.
- **Looks and sound.** The ground follows the water (above). `wall-banked` plays `bank-set` (wet sand slapped down, a splash) and the sound `wall-bank`; a banked pillar holds `sandbank` (a ring of wet sand round its foot and the sea lapping at it) on top of its usual look (`ParticleFx.pillars`).

```mermaid
flowchart TD
  clock["world.time.minutes"] --> lvl["tideLevel<br/>low 6 AM, high 7 PM"]
  pillars["Earth pillars standing on the beach"] --> dams["damsOf<br/>corners within DAM_REACH"]
  heights["Area.sea<br/>heights over the sea (seaHeights, carve, hollow)"] --> cov["covered(area, level, dams)<br/>spread from the sea over lower sand"]
  lvl --> cov
  dams --> cov
  cov --> ta["tideArea<br/>covered corners turned to water,<br/>gathering spots under them gone"]
  ta --> ai["areaIn (here.ts)<br/>walking, reach, drops, spells, drawing"]
  raised["wall-raised on the beach"] --> st["stepTide"]
  st -- "Earth, on tide ground" --> bank["pillars BANKED<br/>(wall-banked), outlast WALL_STEPS"]
  st -- "falling, below the bank's lowest ground" --> fall["the bank comes down (wall-fell)"]
  st --> dry["walkers and drops in the water<br/>moved up onto dry sand"]
  ta --> req["stepTideGoals (requests.ts)<br/>nets under water: spoiled<br/>dry when the tide turns: done"]
```

Placeholders, all Claude's picks: the levels and hours (`LOW_LEVEL`, `HIGH_LEVEL`, `LOW_TIDE`, `HIGH_TIDE`), `DAM_REACH`, the beach's shape (the flats, the creek and the net flat), where the four flats shells lie, the look of a bank and its sound, and the nets job's numbers and words.
