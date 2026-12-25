# Wood cutting

`src/game/timber.ts`, with the table `data/trees.ts` and the `cut` field of an effect. The wind does the axe work: a wind spell bites into a tree in the forest, and a tree cut through falls, gives Wood and leaves a stump that grows back. Decided (Wes, 2026-12-14): any tree in the forest can be cut and the trees of the town and the hill stay standing, the plain wind spell (Gust) takes three casts and the doubled one (Gale) takes one, and a felled tree gives a new item, Wood, which the barrier dome is built of (in place of Firewood). Nothing new is added to the World: a tree keeps its state in the per-prop record every area already has, `world.areas[area].props[id]`, as `cuts` (the cuts in a standing tree) or `felledDay` (the day it came down), so saves did not change version.

```mermaid
flowchart TD
  st["stepTimber<br/>after stepGarden, before stepRequests"] --> here{"the mage's area<br/>in TIMBER_AREAS (the forest)?"}
  here -- "no" --> none["nothing: the town's and the hill's trees stand"]
  here -- "yes" --> ev["this step's effect-landed events<br/>on a prop, with a cut"]
  ev --> tree{"a prop with a tree,<br/>standing (not felled)?"}
  tree -- "no" --> skip["nothing"]
  tree -- "yes" --> add["cuts = cutsIn + the effect's cut,<br/>at most the row's toughness"]
  add -- "below toughness" --> cut["props[id].cuts = cuts<br/>tree-cut (cuts, of, away, pause)"]
  add -- "reaches toughness" --> fell["props[id].felledDay = time.day<br/>spill(): min to max wood, from world.rng,<br/>where the crown lands, after FALL_STEPS<br/>tree-felled (item, count, away, pause)"]
  cut -- "the mage cut it" --> p1["pauseFor(world, CUT_TIER)<br/>a solid hit's pause"]
  fell -- "the mage cut it" --> p2["pauseFor(world, FELL_TIER)<br/>a big hit's pause"]
```

```mermaid
stateDiagram-v2
  [*] --> whole
  whole --> cut: a wind effect lands, cuts below toughness (tree-cut)
  cut --> cut: another cut, still below toughness (tree-cut)
  whole --> stump: cuts reach toughness at once, Gale (tree-felled)
  cut --> stump: cuts reach toughness (tree-felled)
  stump --> whole: regrowDays later
```

- **What is a tree.** A `Prop` with a `tree`, a row id of `data/trees.ts`. Every oak and pine in the town, on the hill and in the forest carries one, but `cuttable(area, prop)` is true only where the area is in `TIMBER_AREAS`, which is only the forest. Elsewhere the wind lands on a tree and nothing happens.
- **Cutting.** `stepTimber` reads the step's `effect-landed` events on props, the same as everything else that reacts to a spell, so a bolt, a spray or a ring that carries a cut all work, and a wide one cuts every tree it covers. An effect's `cut` is how deep it bites: in `data/spells.ts` every spell with a wind effect carries one (Gust 1, Gale 3, and Flame Gust, Mist and Sandstorm 1 each), and no other effect does. It reads only the events reported before it runs, since the felling adds to the same list.
- **Felling.** Once the cuts reach the row's `toughness` the tree falls. Its wood is spilled where the crown hits the ground: `FALL_SPILL` (46) pixels out the way it falls, held back `FALL_STEPS` (35) steps, the moment the fall clip's crown lands (frame `CRASH_FRAME` of `timberView.ts`, which `tests/timber.ts` checks against). Like everything taken from the world it reaches the bag, and `bag.trip`, when the mage collects it (see [Drops](drops.md)). The stump blocks the same ground the trunk did, so walking does not change. A stump takes no cuts and gives nothing more.
- **Which way it falls.** Away from whoever cut it: east (`away` 1) when they stand to its west or dead in line, west (-1) otherwise. Both events carry it, and the scene leans, shakes and drops the tree that way.
- **Growing back.** Nothing ticks. Like a gathering spot, `felled(world, area, prop)` compares `felledDay` with the calendar, and the tree stands whole again once the row's `regrowDays` have passed. `standsOn` gives that day, and `cutsIn` the cuts in a standing tree (0 for one that is whole, down or grown back).
- **A blow, not a chore.** A cut the mage makes lands like a hit in a fight: `pauseFor(world, tier)` in `hitFeel.ts` starts the hit pause for a blow that is not on an actor, by the same rule as a hit (not again within the gap after the last pause), at `CUT_TIER` (1, a solid hit) for a cut and `FELL_TIER` (2, a big one) for the felling stroke. See [Hit feel and the knockout](hit-feel.md).
- **The bot.** The week bot's `chop` in `src/dev/week.ts` cuts trees by the forest path with Gust on days 5 and 6 for the wood its barriers cost.

How it looks is `src/scenes/timberView.ts` (`TimberView`), and the blow itself is hit feel's. A whole tree is its prop's own model. On the stage a tree that is not standing whole is that model bent and dissolved as `TimberView.pose` says, by `cutTree` in `propStage.ts` (see [Shapes and models](hd-stage.md#shapes-and-models)). Where a tree is drawn flat, on the dev area map or for want of a model, `paintProp` in `worldStage.ts` hands it to `TimberView.draw` first, which draws a tree that is not standing whole and says so: the cut stills (`cut1`, `cut2`) for a tree with one or two cuts, the shake (`shake1`, `shake2`) as a cut lands, the `fall` clip, then its last frame blinking out over `FADE_STEPS` (30 steps) over the stump, and the stump while it grows back. The art faces a tree that falls east and is mirrored about the tree's foot for one that falls west. The model and the pictures are read from the same state, so both show the same tree. A cut plays the toon bursts `wood-chips` at the cut and `leaf-burst` from the crown; the felling stroke plays the chips; on the fall's crash frame the crown hits the ground with a leaf burst and a `hit-ring` where it lands, and `WorldLooks.step` kicks the screen (`HitFeelView.thud`) and has `tree-crash` played. Which clip a tree is playing is kept in the view, not the World: it is looks only, is not saved, and is cleared on `area-changed`. `hitFeelView.ts` answers `tree-cut` and `tree-felled` as it does a hit: a tree drawn from its pictures flashes white and recoils the way it leans (its `actor()` takes anything with an id and a place), while a tree's model shakes or falls in its place, a wind spark flies from the cut, the cuts so far pop up like a damage number ("1/3"), and the mage's own cut kicks the screen. `notes.ts` floats "+2 Wood" up from a felled tree, and `sound.ts` plays `tree-chop` on a cut and `tree-chop` and `tree-crack` on the felling. Each tree's clips come from its layout file, `assets/props/trees/<id>.json`, built by `scripts/treeart.py` (see [ASSETS.md](../ASSETS.md)).

Placeholders, chosen by Claude: both rows' numbers (toughness 3, 2 or 3 wood, back after 3 days), the cuts of Flame Gust, Mist and Sandstorm, Wood's sell price, the art (the cut stills, the pine's stump, which is made from the foot of its trunk, the wood chips, the leaf burst and the Wood icon, which are drawn by code), and the two sounds, which nobody has listened to yet. The mage has no clip of his own for cutting: he casts as for any spell.
