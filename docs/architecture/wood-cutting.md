# Wood cutting

A feature in a folder of its own, `src/features/timber/` (see [Features](features.md)): its rules are `rules/timber.ts`, with the tree table `rules/tables.ts` and the `cut` field of an effect. The wind does the axe work: a wind spell bites into a tree in the forest, and a tree cut through falls, gives Wood and leaves a stump that grows back. Decided (Wes, 2026-12-14): any tree in the forest can be cut and the trees of the town and the hill stay standing, the plain wind spell (Gust) takes three casts and the doubled one (Gale) takes one, and a felled tree gives a new item, Wood, which the barrier dome is built of (in place of Firewood). Nothing new is added to the World: a tree keeps its state in the per-prop record every area already has, `world.areas[area].props[id]`, as `cuts` (the cuts in a standing tree) or `felledDay` (the day it came down), so saves did not change version.

```mermaid
flowchart TD
  st["stepTimber<br/>first of stepFeatures, before stepDrops"] --> here{"the mage's area<br/>in TIMBER_AREAS (the forest)?"}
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

- **What is a tree.** A `Prop` with a `tree`, a row id of `rules/tables.ts`. Every oak and pine in the town, on the hill and in the forest carries one, but `cuttable(area, prop)` is true only where the area is in `TIMBER_AREAS`, which is only the forest. Elsewhere the wind lands on a tree and nothing happens.
- **Cutting.** `stepTimber` reads the step's `effect-landed` events on props, the same as everything else that reacts to a spell, so a bolt, a spray or a ring that carries a cut all work, and a wide one cuts every tree it covers. An effect's `cut` is how deep it bites: in `data/spells.ts` every spell with a wind effect carries one (Gust 1, Gale 3, and Flame Gust, Mist and Sandstorm 1 each), and no other effect does. It reads only the events reported before it runs, since the felling adds to the same list.
- **Felling.** Once the cuts reach the row's `toughness` the tree falls. Its wood is spilled where the crown hits the ground: `FALL_SPILL` (46) pixels out the way it falls, held back `FALL_STEPS` (35) steps, the moment the view has the crown land. Like everything taken from the world it reaches the bag, and `bag.trip`, when the mage collects it (see [Drops](drops.md)). The stump blocks the same ground the trunk did, so walking does not change. A stump takes no cuts and gives nothing more.
- **Which way it falls.** Away from whoever cut it: east (`away` 1) when they stand to its west or dead in line, west (-1) otherwise. Both events carry it, and the scene leans, shakes and drops the tree that way.
- **Growing back.** Nothing ticks. Like a gathering spot, `felled(world, area, prop)` compares `felledDay` with the calendar, and the tree stands whole again once the row's `regrowDays` have passed. `standsOn` gives that day, and `cutsIn` the cuts in a standing tree (0 for one that is whole, down or grown back).
- **A blow, not a chore.** A cut the mage makes lands like a hit in a fight: `pauseFor(world, tier)` in `hitFeel.ts` starts the hit pause for a blow that is not on an actor, by the same rule as a hit (not again within the gap after the last pause), at `CUT_TIER` (1, a solid hit) for a cut and `FELL_TIER` (2, a big one) for the felling stroke. See [Hit feel and the knockout](hit-feel.md).
- **The bot.** On days 5 and 6 the week bot (`src/dev/week.ts`) sends out for the wood its barriers cost, and the feature's `fetch` (`dev.ts`) has it cut trees by the forest path with Gust.

How a tree looks is `look/view.ts` (`TimberView`), and what a cut plays is `look/look.ts`.

```mermaid
flowchart LR
  ev["tree-cut, tree-felled"] --> look["timberLook<br/>chips, leaves, a wind spark, the chop,<br/>the blow: a kick, and the cuts so far (1/3)"]
  ev --> play["TimberView.onEvents<br/>this tree shakes, or falls, toward away"]
  play --> step["step, each step the World moves<br/>30 steps of shaking, or 60 of falling<br/>and 30 of dissolving"]
  step -- "FALL_STEPS after the stroke" --> crash["the crown lands: leaves, a ring<br/>takeThud: the kick to that side, tree-crash"]
  step --> draw["draw, for a tree that is busy<br/>(cut, shaking, falling or a stump)"]
  world["cutsIn, felled<br/>read from the World"] --> draw
  draw --> model["the tree's own model: the cut picture on its trunk,<br/>bent over its hinge, dissolving; the stump's model"]
```

- **The tree.** A whole tree is its prop's own model, part of the still scenery. One that is anything else is `busy`, and `draw` shows it in place of the scene: the same model wearing the picture of its trunk with one or two cuts (`cut1`, `cut2`), hinged above the stump's height (`hingeOf`), rocking as a cut lands or laid over as it falls, then dissolving where it lies with the stump's model left standing. The pictures come from the tree's layout file, `assets/props/trees/<id>.json`, built by `scripts/treeart.py` (see [ASSETS.md](../ASSETS.md)).
- **The clips are the view's, not the World's.** Which tree is shaking or falling is looks only, is not saved, and is dropped when the mage goes to another area. A tree on its way down holds still while a cutscene has the World stand still.
- **The blow.** `hitFeelView.ts` gives a feature's blow what it gives a hit: the cuts so far pop up like a damage number, to the side the tree leans, and the screen kicks that way, for the mage's own cuts and for every tree that falls.
- **The dev area map** (`WorldStage.drawMap`) paints every tree whole, cut or not: it shows the props' sprites, not their models.

Placeholders, chosen by Claude: both rows' numbers (toughness 3, 2 or 3 wood, back after 3 days), the cuts of Flame Gust, Mist and Sandstorm, Wood's sell price, the art (the cut stills, the pine's stump, which is made from the foot of its trunk, the wood chips, the leaf burst and the Wood icon, which are made in code), and the two sounds, which nobody has listened to yet. The mage has no clip of his own for cutting: he casts as for any spell.
