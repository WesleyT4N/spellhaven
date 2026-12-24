# Tower upgrades

`src/game/upgrades.ts` and the table `src/game/data/upgrades.ts`. The upgrades are what the mage saves gold for: six things for his tower, ordered from Isolde the smith at the order book beside her in front of the smithy, each paid for in gold and materials and built overnight. Each one then shows in the tower room and on the tower outside. The rules check every order themselves, as they do for the store and the bench: the screen only asks.

| Upgrade (`id`) | Kind | Costs | What it gives once built |
| --- | --- | --- | --- |
| Stew pot (`pot`) | mage | 60 gold, 4 firewood | 25 more maximum health (`UPGRADE.hp`), and the same 25 healed at once unless he is down |
| Mana crystal (`crystal`) | mage | 80 gold, 2 ore | 25 more maximum mana (`UPGRADE.mana`), and the same 25 given at once |
| Drying rack (`rack`) | tools | 70 gold, 2 firewood, 2 imp thorns | Every gathering spot gives one more (`gatherBonus`, read by `stepGather`) |
| Copper still (`still`) | tools | 90 gold, 2 ore, 2 redcaps; only once the bench is mended (`needs: 'brewing'`) | A brew takes half its time, rounded up (`brewTime`, read by `startBrew`) |
| Rune door (`door`) | mage | 120 gold, 3 ore, 2 imp thorns | Mana comes back a point every 22 steps instead of every 30 (`regenSteps`, read by `stepMage`) |
| Stormglass (`stormglass`) | tools | 400 gold, 8 ore, 6 crystals; only once the top floor is open (`floor`, see below) | A glass on the tower's top floor that makes tomorrow's weather from the spells cast into it (see [The weather](weather.md)). Unlike the others' looks it is solid, so `areaIn` leaves it out until it is built |

`world.tower.upgrades` is `{ built, order }`: the ids built, in the order they were built, and the one on order with the day it was ordered, or null. `hasUpgrade(world, id)` is what the rest of the game asks. A save from before the upgrades gets the empty slot from the save's fill (see [Saves](saves.md)); there was no version bump.

```mermaid
flowchart TD
  use["interact at the order book<br/>(town, use: orders)"] --> open{"ordersOpen?<br/>Isolde alive, 6 AM to 6 PM"}
  open -- "no" --> shut["toast: Isolde takes orders by day"]
  open -- "yes" --> screen["OrdersOverlay<br/>scenes/overlays/orders.ts"]
  screen -- "ask: Act order" --> order["order (upgrades.ts), in stepTower"]
  order --> near{"at the book (nearUse)?<br/>orderBlock: built, one on order,<br/>bench not mended or its floor not open,<br/>shut, gold, materials"}
  near -- "refused" --> ref["act-refused: unknown, far, done,<br/>busy, locked, closed, gold or items"]
  near -- "yes" --> pay["gold and materials taken now<br/>order = id and today's day<br/>upgrade-ordered"]
  pay --> night["a later day comes<br/>(sleep, passing out or a defense night)"]
  night --> build["stepUpgrades, first in stepTower:<br/>into built, order cleared,<br/>pot and crystal raise the bars<br/>upgrade-built"]
  build --> look["props with that upgrade draw<br/>in the room and on the tower"]
  build --> toast["toast: Isolde built it overnight"]
```

```mermaid
stateDiagram-v2
  [*] --> none
  none --> ordered: order at the book (upgrade-ordered)
  ordered --> built: first step of a later day (upgrade-built)
  built --> [*]
```

- **One order at a time.** While one is on order every other is refused with `busy`, and a built one with `done`. The checks run in this order: built, busy, locked, closed, gold, items (`orderBlock`); `order` checks first that the id is real and that the mage is within reach of the book (`nearUse(world, 'orders')`). A refusal costs nothing.
- **Built by the next morning.** `stepUpgrades` runs at the top of `stepTower` every step and builds an order once `world.time.day` is past the day it was ordered. Nothing ticks overnight, so whatever moves the calendar builds it. The crystal and the pot raise `maxMana` and `maxHp` once, when built, so they ride in the save with the mage.
- **Isolde's hours.** `ordersOpen` is true while Isolde is alive and the clock is from 6 AM (`ORDERS_OPEN`) to before 6 PM (`ORDERS_SHUT`). Using the book outside that shows a toast and opens nothing ("Isolde takes orders by day.", or "Nobody takes orders now." once she is dead, `smithGone`); once she has died no order can be placed again. What is on order when she dies is still built.
- **The looks.** A prop with `upgrade` set (`Prop.upgrade` in `area.ts`) is part of an upgrade's look: `propSprite` in `scenes/propStage.ts` draws its sprite only once that upgrade is built and nothing before, and it has no use. None but the stormglass is solid. `areas/tower.ts` stands one of each in the home (`built`: the pot left of the fireplace, the crystal on its stand against the right wall between the bookshelf and the tea table, giving off a soft violet light (`propLights`), the rack in the near corner on the left, and the rune rug for the door, flat on the floor between the fire's rug and the doormat), the still is beside the bench in the workshop (`areas/workshop.ts`), and the stormglass itself is on the top floor (`areas/towerTop.ts`). `areas/hill.ts` puts one of each on the tower outside (`onTower`, placed by a point of the tower's own sprite, with its ground line just under the tower's so it draws over the tower and under anyone at the door): the crystal on the spire, a smoking chimney on the roof for the pot, runes round the door's arch, the rack and a copper barrel for the still at its foot, and a brass weather vane on the battlements for the stormglass. The rug's shape in `assets/props/shapes.json` is `flat` and the door runes', the spire crystal's, the chimney's and the vane's `decal`, so they throw no shadow of their own (see [Shapes and models](hd-stage.md#shapes-and-models)). The order book itself is an ordinary solid prop in `areas/town.ts` with `use: 'orders'` (`ORDERS_USE`).
- **The tower from outside.** In a game started from New game the tower itself starts as a ruin and is raised floor by floor (`TOWER_LOOKS`), and the pieces hung on it move to fit (`HUNG`). See [The growing town](growing-town.md).
- **The screen.** `overlays/orders.ts` (menu id `orders`) lists the six with a tick beside one built and an ellipsis beside the one on order. Beside the list: the name, its line, and either what it costs against what he has (short amounts in red) with an Order button, or that it is built or being built. Confirm or a tap on the button asks for the order (`{ kind: 'order', upgrade }`), and the step's answer is written along the bottom ("Ordered. It will be ready by morning." or why not). It works by key and by tap, and a tap outside closes it.
- `upgrade-built` has a toast (`scenes/toasts.ts`); each event has its own sound (`upgrade-ordered`, `upgrade-built` in `scenes/sound.ts`). On a touch screen the big button turns into Order at the book (`useHint` answers `orders`).

- **Floors.** `floorOpen(world, area)` in `src/game/areas/floors.ts` says whether a floor of the tower is open. In a game started from New game each is raised with spells (see [Raising the tower](raising-the-tower.md)); in any other the tower stands, and its top floor (`tower-top`) opens once the other five upgrades are built. An upgrade's `floor` in `data/upgrades.ts` is the one it waits for: the home for the pot, crystal, rack and rune door, the workshop for the still, the top floor for the stormglass. Until then its order is refused with `locked`, and the order book says the floor comes first. The stairs and the exit up them name the floor they lead to (`floor` on a `Prop` and an `Exit`), and `areaIn` leaves both out until it is open. The home's stairs lead to the workshop, and the workshop's to the top floor.

Placeholders, all Claude's picks awaiting tuning: which six upgrades there are, their names and lines, every cost, every number they give (25 health, 25 mana, 22 steps, half the brew, one more per spot), Isolde's hours, where the book stands, which floor each waits for, and where each piece stands in the room and on the tower.
