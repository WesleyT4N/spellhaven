# Actors and the mage

`src/game/actors.ts`. The mage, villagers and monsters are all an `Actor`: an id, a kind, a team, the data-table row it came from, a position, a facing (8 directions), a state with a step counter, HP, an `invuln` counter, and the feet box it stands on. Spells, collision and drawing treat them alike. Walking and blocking use the feet box, and between the mage and a villager `PERSONAL_SPACE` too (10 pixels more each side and 8 more front and back, in `area.ts`), so he stops short of their drawn bodies instead of walking into them. Someone already that close (a villager walked up, a scene put them there) may still step away. The numbers are placeholders. Spells land on the hurt box, `hurtBox(actor)`: for a monster that is `MONSTER_BODY`, 28 by 24 pixels of ground centred on its feet, about the size of its drawn body and much bigger than its 18 by 8 feet, so a spell that crosses the sprite lands; for everyone else it is the feet. `gapTo(actor, x, y)` is how far a point is from that box, which sprays and rings measure against their radius. The numbers are placeholders. `hurt` and `mend` are the only way HP changes and keep it between zero and the maximum. While an actor's `invuln` is above zero, `landEffect` lands no damage on it; whoever sets the counter counts it down (`stepMage` does for the mage, nothing does yet for anyone else). An actor at zero HP is dead, stops blocking, and is removed from its area at the end of the step.

Villagers are placed at their daytime spots by `villagers.ts`; what they do is in [Villagers and talk](villagers.md). Monsters are placed on spawn points by `monsters.ts` (see [Monsters](monsters.md)).

`src/game/mage.ts` adds the area he is in, a velocity (`vx`, `vy`, map pixels per step), the dodge's rest counter, mana, and the cast in progress.

**Mana comes back by itself.** Each live step `stepMage` calls `regenMana`, which counts the step in `mage.regen` and gives back one point of mana every `MANA_REGEN_STEPS` (30 steps, two points a second), up to a full bar; once the tower has the rune door it is every 22 steps (`regenSteps` in `upgrades.ts`), and after a bath in [the growing town](growing-town.md) in half the time for the rest of the day (`manaSteps` in `features/content.ts`). The Fresh spring skill takes a quarter off whatever it is. Steps spent casting count for nothing, a knocked-out mage (zero HP) gets nothing back, and the counter goes back to zero while the bar is full and at the change of day (`endDay`). The rate is a placeholder. Food, potions and sleep fill the bar far quicker.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> walk: direction held
  walk --> idle: released (he slides to a stop)
  idle --> cast: cast pressed and beginCast gives a spell (cast-start)
  walk --> cast: cast pressed and beginCast gives a spell (cast-start)
  idle --> idle: cast pressed and it fizzles (spell-fizzled)
  cast --> cast: direction held, he shuffles and does not turn
  cast --> idle: after the spell's castSteps (cast-end)
  cast --> dodge: dodge pressed and rested (cast-cancelled, dodge-start)
  idle --> dodge: dodge pressed and rested (dodge-start)
  walk --> dodge: dodge pressed and rested (dodge-start)
  dodge --> idle: after DODGE_STEPS
```

The aim lock is not a state: it is `mage.lock`, which holds beside any of these (see below).

**Walking has momentum.** `steer(world, intent, topSpeed, turn)` is the one way the mage walks. Each step it moves his velocity toward the held direction at `topSpeed` (or toward zero when nothing is held) by a fixed amount, in a straight line, then moves him by that velocity. He reaches `WALK_SPEED` (96 px/s) in `ACCEL_STEPS` (6) and slides to a stop in `STOP_STEPS` (7), so starts, stops and turns are eased and a reversal passes through a standstill. A diagonal tops out at the same speed as a straight line. He faces the held direction at once (unless `turn` is false). `state` follows the keys, not the velocity: he is `idle` as soon as the direction is released, while he is still sliding. Anything that should slow his walk calls `steer` with a lower top speed.

```mermaid
flowchart LR
  intent["Intent x, y"] --> target["target velocity<br/>direction x topSpeed, or zero"]
  target --> ease["steer: velocity closes on the target<br/>by at most one step of acceleration"]
  dodge["dodge: velocity = facing x dodgeSpeed(t)"] --> move
  ease --> move["moveMage: moveActor in pieces of 2px or less"]
  move --> hit["an axis that hits something<br/>loses its speed, the other slides on"]
```

**Aim lock.** `mage.lock` is the id of the actor he is locked onto, or null. A lock press (`Intent.lock`) with no lock takes one through `pickLock`: the nearest living actor of the other side within `LOCK_RANGE` (200 px), where one more than 60 degrees off his facing counts as 200 px further away, so the foe in front of him wins over a nearer one behind. A press with a lock lets go. `stepLock` runs at the top of `stepMage` and drops a lock whose target is further than `LOCK_BREAK` (280 px), has left the area or is dead; when the target died, the lock moves straight on to the next foe `pickLock` finds. A knockout drops it too. While a lock holds he faces his target at the start of every step, to the nearest of the eight facings (`dirToward`), whatever he is doing: `steer` no longer turns him, so he backs away and sidesteps still facing it, and through a cast he turns with it. The one exception is a dodge, which keeps its own direction; he faces the target again when it ends. His spells go straight at the target and not just along the facing: see [Spells and the effect pipeline](spells.md). The play scene draws a turning gold ring under the target (`drawLock` in `monsterView.ts`, the `lock-on` effect sheet). All the numbers are placeholders. Walking toward the target plays the walk clip; walking any other way (more than about 50 degrees off his facing) plays `guardStep`, a wary shuffle with the staff held ready, in the direction he faces. `worldLooks.ts` picks it in `guardMove`, the way `castMove` picks the cast's two walking clips.

```mermaid
flowchart LR
  press["lock pressed"] --> has{"locked?"}
  has -- "no" --> pick["pickLock: nearest foe within LOCK_RANGE,<br/>the one he faces first"] --> on["mage.lock = id (lock-on)"]
  has -- "yes" --> off["mage.lock = null (lock-off)"]
  on --> each["every step: face the target,<br/>spells aim at it"]
  each --> lost{"too far, gone or dead?"}
  lost -- "dead" --> pick
  lost -- "too far or gone" --> off
```

**The dodge step.** Dodge (Shift) starts a 14-step hop (`DODGE_STEPS`, about 0.23 s) in the held direction, or the way he faces when nothing is held. The direction is locked, and his speed follows `dodgeSpeed(t)`: 400 px/s on the first step, easing in a straight line down to walking speed on the last, a little under two tiles in all. He then comes out at a walk and steers as usual. For the first `DODGE_INVULN` steps (10, 0.17 s) his `invuln` is set, so no damage lands on him. He cannot dodge again until `DODGE_REST` steps (24, 0.4 s) after one ends (`dodgeCd`), which is the only thing that stops a dodge from starting. **A dodge interrupts a cast**: `tryDodge` drops the cast with a `cast-cancelled` event, its spell never goes off, and the scene removes the rune circle. The mana the cast spent as it began stays spent (a placeholder). A cast pressed during a dodge is remembered (`castQueued`) and starts on the step the dodge ends. A fast move is made in pieces of 2px or less, so a dodge stops flush against a wall and cannot skip past anything. With no HP left he does nothing. All the numbers are placeholders picked for feel. The dodge has its own clip (`dodge.png`, 4 frames at 17 fps), which `drawMage` (`characterView.ts`) plays once over the dodge, with a trail of two fading copies of the same frame behind him. 

**Casting.** When cast is pressed, `beginCast` in `runes.ts` either returns the spell row the runes make, with its mana already spent, or reports a fizzle and the mage carries on as he was. A cast lasts the spell row's `castSteps`. Spells are aimed by facing, in eight directions: the way he faces when cast is pressed is the way the spell goes, and he cannot turn until it has gone off (under an aim lock he keeps turning to his target and the spell goes at it). A shot gets aim assist on top (see [Spells and the effect pipeline](spells.md)). During the cast he walks through `steer` at `CAST_WALK` (0.4) of his walking speed (0.7 with the Walking words skill) with turning off, so he can back away from something while still casting at it; whatever speed he had when the cast began drops to that at once. Monsters hurt the mage, and at zero HP he is knocked out (see [Hit feel and the knockout](hit-feel.md)). The sheets are described by `assets/characters/mage/mage.json` and drawn by `drawMage` in `characterView.ts`, which picks one clip per action: `walk` when walking, `guardStep` when he walks any way but toward a foe he is locked onto, `dodge` for the dodge step, on a step of a cast in which he moved, `castWalk` if he moved roughly the way he faces and `castStrafe` (a sidestep) if he moved sideways or backwards, `cast` (the throw) for a spell whose shape is a bolt, `channel` (staff raised, played once and held) for sprays and rings, and `wallCast` (the staff driven into the ground, played once and held) for walls.
