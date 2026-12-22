# Lasting states and reactions

Decided (Wes, 2026-12-18, the spell crafting design): elements leave lasting states on what they land on, and the next element reacts with the state. `src/game/states.ts` holds them in `world.states.actors`, a record by actor id of the state held (`id`), the steps it has `left`, and who put it there (`by`, `team`). The mage, monsters and villagers hold states (`holdsStates`); props that catch fire hold them too (below); other props and the ground do not (crops have their own rule, see [The garden](garden.md)). Decided (Wes, 2026-12-18, "No friendly fire"): an element leaves no state on its own side, so the mage's spells never set one on himself and a monster's never on another monster. Villagers are the exception: his water and earth do soak and muddy them, but fire never lands on a villager (`landElement` returns before it reacts), so one is only ever Wet or Muddy (see [Villagers and talk](villagers.md)). A state is dropped when its holder dies or is no longer in the mage's area.

`landEffect` (`effects.ts`) calls `landElement` last, for any `fire`, `water`, `earth` or `wind` effect that lands on a living actor of the other side or a villager, unless the effect says `react: false`. That one call reads the state it finds and the element that arrived, and follows this table. It reports a `reaction` event and, when the state changes, `state-changed` (`from`, `to`, `why`, and the holder's `row`, so the scene can pick a monster's own look and sound).

| Lands on | nothing | Wet | Burning | Muddy | Baked |
| --- | --- | --- | --- | --- | --- |
| fire | Burning, if its row `burns` (caught) | cleared, and a steam scald (steam) | longer | Baked (baked) | nothing |
| water | Wet (wet) | longer | Wet (doused) | cleared (washed) | nothing |
| earth | nothing | Muddy (muddied) | cleared (smothered) | longer | nothing |
| wind | nothing | cleared (dried) | sets burning every stateless foe that burns within `FAN_REACH` (fanned) | cleared (dried) | nothing |

```mermaid
stateDiagram-v2
  [*] --> Wet: water
  [*] --> Burning: fire, on something that burns
  Wet --> [*]: fire (steam scald), wind, wears off
  Wet --> Muddy: earth
  Burning --> Wet: water
  Burning --> [*]: earth, wears off
  Muddy --> Baked: fire
  Muddy --> [*]: water, wind, wears off
  Baked --> [*]: wears off
```

- **What each does.** Wet: pushes on it go `WET_PUSH` (1.5) times as far (`pushShare` in `shove`). Burning: every `BURN_EVERY` steps (a second) it loses `BURN_DAMAGE`, if the one who lit it is on the other side; that hurt is an `actor-hurt` marked `dot`, so `noteHits` gives it tier 0, no pause and no knockback, and a monster is not staggered by it. Muddy: it walks at `MUDDY_SPEED` (half). Baked: it cannot move (`speedShare` 0), and a monster neither thinks nor counts its clip on, so it holds its pose. `speedShare` is read in `steer` for the mage and in `stepMonsters`.
- **Steam.** Fire on something Wet clears it and lands `fire` for `STEAM_DAMAGE` on every other-side actor within `STEAM_REACH`, with `react: false` so the scald starts nothing more, and `seeps`, so it gets into a shell.
- **Each monster's own reaction** (fields on its row in `data/monsters.ts`, from the design's monster tactics):
  - Lantern Shade, `dousedTimes: 2`: while Wet its lantern is out, and `landEffect` multiplies the damage of every hit on it by 2 (`douseTimes`), on top of its weakness to water. It shows the `doused` clip (eyes shut, lantern dark) in place of idle and walk, its light in the stage goes out, and `lantern-out` / `lantern-relit` play with a burst when it gets Wet and when that ends.
  - Shell Crab: fire on it while it is Wet steams inside the shell, so the hit and the scald get through even when it is tucked in (no `hit-blocked`).
  - Bramble Imp, `spreads`: while Burning, every burn tick (`BURN_EVERY`) it sets Burning every stateless foe that burns within `SPREAD_REACH` (32 pixels), as fanning does (reaction `caught`). The Capling burns but does not spread it.
  - Capling, `muddyStill`: while Muddy it cannot spit. In reach of its target it waits instead of winding up, and spits again once the mud is gone.
- **Lengths.** Each state lasts `STATE_STEPS` (Wet 20 s, Burning 4 s, Muddy 8 s, Baked 3 s); the same element again adds that much once more, up to `LONGEST` (2) times it. `stepStates`, right after `stepSpells`, counts each down and reports `state-changed` with `why: 'wore-off'` at 0.
- **Spells that are already a reaction.** A named spell whose two elements would react with each other on landing marks one of them `react: false`, so Steam does not douse what it hits, and Magma, Mist and Sandstorm leave the state their first element makes. Built spells copy that from the named row (`reshape` copies each effect whole).
- **Looks and sounds.** `statesFx` (`worldFx.ts`) holds a steady effect on each holder for as long as its state lasts (`state-wet`, `state-burning`, `state-muddy`, `state-baked` in `worldRecipes.ts`), asking `anyHeld` (`states.ts`) first so it walks nobody when no state is held, and `fxFromEvents` plays a burst for each reaction (`react-steam`, `react-douse` and so on, `state-soak` for Wet) and for Burning and Baked wearing off (`burn-out`, `bake-break`). Each reaction has its own sound, a burn tick replaces the hit sound, and the two wearing off have theirs (`soundsForEvents`). Only the Lantern Shade has a clip of its own for a state (`doused`, for Wet); otherwise the particles show it, and Baked holds the pose.
- **Props that catch fire.** A prop whose entry in its area says `catches` (`area.ts`) holds Wet or Burning, in `world.states.props` keyed `<area>/<prop>` (`propKey`). `landEffect` calls `landPropElement` for any element effect that lands on a prop (spells land on the props of the mage's area), unless it says `react: false`. It follows the table above, but a prop is never Muddy or Baked: earth on a Wet prop leaves it be, fire on a Wet one only steams (no scald), and wind on a Burning one fans the flames onto every stateless prop that catches within `FAN_REACH`. It reports `reaction` with `prop` in place of `actor`, and `prop-state-changed` (`area`, `prop`, `from`, `to`, `why`). `stepStates` counts props down first, in every area. Two options on `catches`: `fed`, a fire that does not burn out by itself, only when it is put out (Tobin's hay bales, `hay-1` to `hay-3`); and `burnsTo`, the stage the prop is put in when its fire burns out, which also reports `brambles-burned` and marks the `prop-state-changed` `gone` (the forest path's four bramble patches, `brambles-1` to `brambles-4`, burn to stage 1, which draws nothing). A prop in its `burnsTo` stage is gone for spells: `spellArea` (`here.ts`) is the mage's area without those props, and every spell shape and shot reads it in place of `areaHere`, so nothing lands on or is stopped by burned brambles. `lightProp` sets one alight without a spell (a request that opens with the hay on fire), `clearProps` takes the states off a request's props when it ends, and each morning `clearAllProps` clears them all, so nothing burns or stays soaked overnight. `statesFx` holds the look part way up the prop (`PROP_LOOK_UP` of its height, `PROP_LOOK_FORE` toward the camera), with a blaze of its own for a fire (`prop-burning`).
- All the numbers, and which monsters burn (`burns` on the Bramble Imp, the Capling, the Dusk Moth, the Bark Ram and the Briar Mother), are placeholders, as are `dousedTimes` and `SPREAD_REACH`, and which props catch fire.
