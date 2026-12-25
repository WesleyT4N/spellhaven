# The store, the alchemy bench and eating

`src/game/store.ts`, `alchemy.ts`, `consume.ts` and `tower.ts`, with the tables `data/items.ts`, `data/recipes.ts` and `data/repairs.ts`. This is the loop that turns what the mage gathers into gold, and gold and gathered things into potions: sell at the store, buy food and the ingredients that do not grow, mend the bench, brew, and eat or drink to get health and mana back. Mana also comes back by itself, slowly (see [Actors and the mage](mage.md)).

```mermaid
flowchart LR
  forest["Gathering<br/>herb, redcap"] --> bag["world.bag"]
  garden["The garden<br/>herb, redcap"] --> bag
  bag -- "sell" --> gold["world.progress.gold"]
  gold -- "buy: honey, moon salt,<br/>bread, berry pie, seeds,<br/>firewood, thorns, fish, hot stew,<br/>more as the town grows" --> bag
  gold -- "40 gold, 3 herbs, 2 redcaps" --> repair["repair the bench<br/>unlock flag: brewing"]
  bag --> repair
  repair --> brew["brew a recipe<br/>ingredients leave the bag,<br/>ready 3 game hours later"]
  bag --> brew
  brew -- "collect" --> bag
  bag -- "eat or drink:<br/>bag screen, Z, X" --> use["0.6 s, then the item's effects<br/>land on the mage (landEffect)"]
  use --> bars["HP and mana"]
```

Every one of these is asked for, never done, by the screen: a menu puts an `Act` on the step's `Intent` and `stepTower` checks it against the World. Each rule checks for itself that the mage is standing at the right prop (`nearUse`: within reach of a prop whose `use` is `store` or `bench`), so an act sent from anywhere else is refused with `far`. A refusal is an `act-refused` event with its reason and changes nothing.

The store (`store.ts`) is a stall on the north-east corner of the town square, with the coin sign beside it and no keeper yet. It is open from 6 AM to 6 PM. What it always sells are the items with a buy price of their own; a growing town adds more at each of its levels (`stock` puts the features' `shelf` round them, see [The growing town](growing-town.md)), and what the next level brings stands last, with that level in place of a price, and cannot be bought yet. `buy` takes one of an item for its price; `sell` takes one of anything in the bag and pays its sell price through `grant()`. Every sell price is below the buy price.

The bench (`alchemy.ts`) stands in the tower's home, broken, and in the workshop once that is raised (see [Raising the tower](raising-the-tower.md)). `repair` takes the row's gold and items and grants its unlock flag. `startBrew` takes a recipe's ingredients and writes down the game minute it will be ready (half the recipe's time, rounded up, once the tower has the copper still: `brewTime` in `upgrades.ts`). One brew runs at a time. Time is `gameMinutes(world)`: the day and the minute of the day as one number, so a brew runs across midnight and is simply ready if the mage comes back days later. `stepBrew` reports `brew-ready` once when that minute comes, and pressing interact at the bench then hands over the potion (`collectBrew`). The clock does not run yet, so today a brew only finishes when a test or the dev script moves the time.

```mermaid
stateDiagram-v2
  [*] --> broken
  broken --> empty: repair (gold and items)
  empty --> brewing: brew (ingredients)
  brewing --> ready: gameMinutes reaches readyAt
  ready --> empty: interact at the bench (the potion goes in the bag)
```

Eating and drinking is a mage state, `use`, like a cast: `beginUse` (`consume.ts`) starts it from standing or walking, he ambles at 40% of walk speed for 36 steps (`USE_WALK` and `USE_STEPS` in `mage.ts`), and only then (`finishUse` in `mage.ts`, which `stepMage` calls) is the item taken from the bag and its effects landed on him through `landEffect`, which is where `mana` on an effect restores mana. It is refused when he has none, when it would restore nothing (`full`), and while he casts, dodges or is down (`busy`). A dodge breaks it off and the item is kept; a hit pause holds it like everything else; a knockout drops it. The two quick slots (`world.tower.quick`) hold item ids, fill themselves with the first food or potion he picks up, keep their item when he runs out, and are set from the bag screen (an item dragged onto one, or the quick item key pressed on it).

The screens: `overlays/store.ts` has a Buy and a Sell list with the chosen item's line and what it restores beside it, as a heart and a drop with numbers, and trades one at a time. A list longer than its box scrolls by the keys, the wheel or a finger slid along it (`scrollList.ts`). `overlays/bench.ts` shows the repair and what it costs against what he has, then the recipes with their ingredients, then the brew's progress. `scenes/towerView.ts` picks the bench's sprite (broken or mended), and its `brewFx` holds the toon bubbles or glint over its cauldron (see [Spell effects](spells.md#spell-effects)). The same file draws the rest of how the room looks beyond its props: `drawOnProp` draws the windows over the `room` prop; on the HD stage they stand as a card of their own just in front of it (`propLights` in `propStage.ts`), and the dev build's flat map (`WorldStage.drawMap`) draws them right after the prop. The fire in the fireplace is a held toon effect (`hearth-fire`, placed by `propFx.ts`). The room's light is the stage's (see [Rooms on the stage](hd-stage.md#rooms-on-the-stage)). The mage's `consume` clip plays once over the 36 steps, for food and potions alike; crumbs, hearts or drops (`worldFx.ts`) show which it was.

Stand-ins: the stall and having no keeper, the room's layout, every price, both recipes and their three hours, the repair's cost, the store's hours, the 0.6 seconds and the amble, and one shared clip for eating and drinking.
