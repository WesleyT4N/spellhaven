# The forest, the bag and gathering

`src/game/areas/forest.ts` is the forest: forest floor thick with trees, grass clearings joined by a dirt path, a pond, and monsters in its clearings and the south grove (see [Monsters](monsters.md)). It is one map about as big as the town, which is decided; its layout, where it joins the town and what grows there are stand-ins. The clearings and paths are painted by hand. The trees are placed by a rule: about half of the tiles that are all forest floor get an oak or a pine, chosen by a fixed hash of the tile, so they stand in the same places every time. No tree stands on the face of a ledge (see [Hills and ledges](height.md)). A tree blocks only its trunk. Any of them can be cut down with a wind spell for wood (see [Wood cutting](wood-cutting.md)).

`src/game/bag.ts` holds the bag, and `src/game/gather.ts` the gathering rule. A gathering spot is a `Prop` with `use: 'gather'` and a `plant`, a row of `data/plants.ts` saying which item it gives, how many, how many days it takes to grow back and its two sprites. Spots are not solid: the mage walks over them.

**The hotbar** (`src/game/hotbar.ts`) is six slots in the bag (`world.bag.bar`) with one in hand (`world.bag.held`). What the action key (`intent.cast`) does depends on the item in hand, marked on its row of `data/items.ts`: the staff (`hold: 'staff'`) casts, and `readRunes` and `stepMage` do nothing with runes or casts without it (a rune press reports `no-staff`); a defense (`hold: 'place'`) is set down by `stepDefense`; a seed (`hold: 'sow'`) does nothing with the action key and only picks what the interact key sows in [the garden](garden.md); food or a potion is eaten or drunk through `beginUse`; an empty hand does nothing. `intent.hold` takes a slot in hand and `intent.cycle` steps to the next filled one. The mage starts with the staff in the first slot and in his hand; it cannot be sold. The staff and any defense he owns always have a slot (`tidyBar`, which `stepWorld` runs at the end of every step, also empties a slot whose item has run out and hands him the staff again if that was the one in hand). Food, potions and seeds go on the bar only when the player puts them there from the pack screen (`{ kind: 'bar', item }` puts one on or takes it off). `placeOnBar` puts an item in a chosen slot (`{ kind: 'bar', item, slot }`, what dragging it there in the bag screen asks for). Anything that can be held (the staff, defenses, seeds, food, potions) can go in any slot. An item already on the bar changes places with what was in the slot. A new item takes the slot: food or seeds that were there come off the bar, and the staff or a defense that was there moves to a free slot, refused with `full` when there is none. `bag.held` follows the item in hand, so he keeps holding the same thing. With an item other than the staff in hand the play scene draws the mage's carry sprites instead (`carryIdle` and `carryWalk` in `mage.json`: no staff, both hands up) and the item's icon over his head, resting on the tip of his hat (`drawCarried`, placed by `carryAt`). The dodge step and eating keep their own clips, and with an empty hand he is still drawn with the staff, which is a stand-in. While he floats a piece of furniture he holds nothing and is drawn with his levitate clips instead, whatever is in hand (`levitateIdle` and `levitateWalk`: no staff, both arms held out toward the piece, a pale glow on his hands; see [Moving the furniture](furniture.md)).

```mermaid
flowchart TD
  key["interact pressed"] --> si["stepInteract<br/>reports interact (use: gather, the prop)"]
  si --> sb["stepGather reads this step's interact events"]
  sb --> ripe{"ripe?<br/>never picked, or day >= pickedDay + regrowDays"}
  ripe -- no --> nothing["nothing happens"]
  ripe -- yes --> count["count: min to max, from world.rng"]
  count --> rack["plus gatherBonus: one more<br/>once the drying rack is built"]
  rack --> mark["areas[area].props[prop].pickedDay = time.day"]
  mark --> spill["spill(): the count lands on the ground<br/>beside the spot, away from the mage (dropped)"]
  spill --> ev["reports gathered (prop, plant, item, count, where)"]
  ev --> pic["PlayScene: the spot draws its picked sprite"]
  spill -. "see Drops" .-> fly["the pieces fly to the mage:<br/>grant(), bag.trip, a pickup note"]
  day["time.day moves on (the day loop)"] -. "makes it ripe again" .-> ripe
```

```mermaid
stateDiagram-v2
  [*] --> ripe
  ripe --> growing: picked (gathered)
  growing --> ripe: regrowDays later
```

- Nothing ticks to grow a spot back. `ripe(world, area, prop)` compares the day it was picked with the calendar, so whatever moves `world.time.day` grows the forest back. The day loop is not in yet, so in play a picked spot stays picked; the dev script's `day <n>` moves the calendar.
- Everything gathered lands on the ground first through `spill()` and reaches the bag only when the pieces fly to the mage (see [Drops](drops.md)), which is when `bag.trip` counts it.
- `bag.trip` counts what was gathered since the mage last left the town (`HOME`), for the knockout rule to read when it lands. It is never more than the bag holds: taking items out shrinks it, and a step in the town clears it.
- Six rows today, all placeholders. In the forest: a herb patch (1 or 2 herbs, back in 2 days), a redcap cluster (1 redcap, back in 3 days) and fallen branches (`deadwood`, 1 or 2 firewood, back in 2 days); nine herb patches grow in the clearings, eight redcap clusters under the trees and four lots of fallen branches lie about the forest. On the beach: seashells (`shell-bed`, 1 or 2 Seashells, back in 2 days), a salt crust (`salt-rock`, 1 Moon salt, the store's `salt` used for mana potions, back in 3 days) and driftwood (1 or 2 firewood, back in 2 days); seven shell spots lie along the water's edge, four salt crusts by the rocks and four driftwood higher on the sand. The beach adds no rule of its own: its spots are the same `use: 'gather'` props.
