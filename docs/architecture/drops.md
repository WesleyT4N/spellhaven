# Drops

`src/game/drops.ts`. Everything taken from the world lands on the ground before it reaches the bag: a monster's drop, a gathering spot's herbs, a garden crop, a felled tree's wood. Each is spilled as a few pieces that pop out, arc through the air and bounce to rest; once one has settled, walking near it makes it fly to the mage, and when it reaches him it goes into the bag. Decided (Wes, 2026-12-16): the pieces fly to the mage when he comes near (no key to press), everything taken from the world drops this way while what a villager, the store, the bench or the order book hands over still goes straight into the bag through `grant()`, and a piece left lying stays until the end of the day (it waits in its area when he leaves and is swept away when a new day starts).

```mermaid
flowchart TD
  take["stepMonsters (a kill's drops), stepGather (gathering),<br/>stepGarden (a harvest), stepFeatures (a tree felled, a rock broken)"] --> spill["spill(world, events, item, count, x, y, from?, delay?):<br/>up to MAX_PIECES pieces into world.drops.list,<br/>the count shared between them (dropped)"]
  spill --> sd["stepDrops, after stepFeatures:<br/>only the pieces in the mage's area move"]
  sd --> air["in the air: GRAVITY pulls it down,<br/>it slides along the ground's free tiles"]
  air -- "touches the ground" --> land["drop-landed (bounce 1, 2, ...)<br/>bounces again, or comes to rest<br/>on the nearest free ground (restSpot)"]
  land --> rest["at rest"]
  rest -- "canPull: landed, SETTLE steps out,<br/>mage up and within PULL" --> fly["drop-pulled: flies straight at him,<br/>faster each step, up to his satchel"]
  fly -- "within CATCH" --> catch["grant(): into the bag, bag.trip outside the town,<br/>drop-collected"]
  day["day-started"] -. "sweeps every piece left,<br/>but for items marked keep" .-> sd
```

```mermaid
stateDiagram-v2
  [*] --> waiting: spilled with a delay (t below 0, unseen)
  [*] --> air: spilled
  waiting --> air: its delay is over
  air --> air: a bounce (drop-landed)
  air --> resting: too slow to bounce (drop-landed)
  resting --> flying: settled, mage within PULL (drop-pulled)
  flying --> [*]: reaches him (drop-collected)
  resting --> [*]: a new day (into the bag, if its item is marked keep)
```

- **The World.** `world.drops` is `{ list, next }`: every piece of every area, each a `Drop` with an id (from `next`), its area, item and count, where it is (`x`, `y`) and how high (`h`), its speed (`vx`, `vy`, `vh`), the steps since it popped out (`t`), its bounces and the steps it has been flying. All of it moves only in `stepDrops`, with the World's random numbers, so a save in mid-air plays on the same.
- **Spilling.** `spill` makes up to `MAX_PIECES` (4) pieces and shares the count between them as evenly as it goes (7 herbs are pieces of 1, 2, 2 and 2). They land between `LAND_NEAR` and `LAND_FAR` pixels out. Given `from`, where the one taking it stands, they fan out on the far side of the spot from him, so they land where they can be seen rather than under his feet; a monster's drops spread all round. Given `delay`, they wait that many steps unseen before they pop out (a tree's wood waits for its crown to land, see [Wood cutting](wood-cutting.md)).
- **Landing.** A piece in the air falls by `GRAVITY` and moves along the ground one axis at a time, stopping on an axis where it could not stand (`canStand` with `PIECE_FEET`), so it never lands in a wall, a trunk or the water. Each touch of the ground is a bounce (`BOUNCE_UP`, `BOUNCE_ALONG`) until it is too slow (`REST`); then it rests, moved to the nearest free ground if it was spilled inside something (`restSpot`).
- **Flying in.** A resting piece flies once it has landed, has been out `SETTLE` (30) steps, so its landing is seen, and the mage is up and within `PULL` (48 pixels, about a tile and a half). It goes straight at him through anything, starting at `FLY_START` and gaining `FLY_GAIN` a step up to `FLY_MAX`, rising toward `AIM_H` over his feet, and never stops once started. Within `CATCH` of him it is paid through `grant()` and counted in `bag.trip` outside the town (`HOME`), which is where gathering's trip count is kept now.
- **Areas and days.** Only the area the mage is in is stepped, so pieces elsewhere wait where they lay. A `day-started` event clears the whole list.
- **Looks.** `src/scenes/dropView.ts` draws each piece in the mage's area as its item's icon (the kit icon the bag shows) at twice its size (`DROP_SCALE`), standing up as a small card on the HD stage, with a soft round shadow under it while it is not flying. A resting piece hovers a little, out of step with the others (`dropLift`: `HOVER`, `HOVER_MID`, `HOVER_STEPS`). When pieces are caught the play scene's pickup note (`notes.ts`) shows "+N Item" over the mage, adding up pieces of one item caught close together; see [Scenes, overlays and HUD](scenes.md).
- **Sounds.** A piece's first touch of the ground plays `drop-land` (a soft low tok); its later bounces are silent. A catch plays `drop-collect` (a swish into a low pop) in place of the item `pickup` chime, and catches close together climb in pitch (`catchRate` in `sound.ts`: up `CATCH_RISE` a catch within `CATCH_RUN` steps of the last, at most `CATCH_TOP` steps up).
- **Tools.** The dev script's `pickup` puts every piece in the mage's area straight into the bag (and the trip), for tests that do not care how it got there. The week bot's `collect()` walks to the pieces lying nearby after a fight, a gathering or a felling, unless a monster is close.

Placeholders, chosen by Claude: `PULL`, `SETTLE`, the speeds, bounces and distances, four pieces at most, the hover, drawing a piece as its bag icon (no art of its own) and both sounds (one take each, not yet listened to by a person).
