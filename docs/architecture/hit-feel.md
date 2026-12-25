# Hit feel and the knockout

Brought over from [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel) (`src/game/hitFeel.ts`, `TUNING.hitStop` and `docs/FX.md` there), with its numbers as starting values. As there, it is split in two: what changes play is a rule in `src/game/hitFeel.ts` and lives in the World; what is only looks is in `src/scenes/hitFeelView.ts` and is never saved.

```mermaid
flowchart TD
  land["landEffect<br/>actor-hurt, actor-died"] --> note["noteHits (end of stepMonsters)<br/>tier and direction per hurt"]
  note --> hit["'hit' event"]
  note -- "the mage dealt or took it" --> pause["feel.stop: hit pause<br/>feel.slow: slow motion after a finishing blow"]
  note -- "mage at zero HP" --> down["knockout: mage-down"]
  pause --> gate["stepHitPause, at the top of the next steps<br/>(only stepCrossing comes before it)<br/>returns null: nothing moves"]
  down --> gate
  hit --> mon["monsters.ts<br/>knockback, stagger, drops"]
  hit --> view["hitFeelView.ts"]
  view --> kick["screen kick and shudder"]
  view --> flash["white flash and recoil of whoever was struck"]
  view --> spark["spark by tag and tier, ground ring"]
  view --> num["damage number<br/>(weak: bigger, gold, chevrons over it;<br/>resisted: smaller, grey, a shield over it)"]
  blocked["landEffect<br/>hit-blocked off a shell"] --> clink["hitFeelView.ts<br/>one shell-clink glint, no number, no pause"]
  timber["stepTimber (timber.ts)<br/>tree-cut, tree-felled"] -- "the mage's own cut:<br/>pauseFor(CUT_TIER or FELL_TIER)" --> pause
  timber --> view
  crash["TimberView: a felled crown lands"] -- "thud()" --> kick
```

| Technique | Rule or look | What it does here |
| --- | --- | --- |
| Hit tiers | Rule (`tierOf`) | 0 light, 1 solid (8 HP or more), 2 big (15 or more, or a kill), 3 a finishing blow (the last monster standing in the area, or the mage's knockout). Everything below follows from the tier |
| Hit pause | Rule (`stepHitPause`) | The world stands still for 3, 6, 10 or 23 steps by tier (Spell VS Steel's 0.045, 0.105, 0.165 and 0.375 seconds). The mage stays in the clip he was in. Only hits the mage deals or takes pause it. A hit within 11 steps of the last pause does not pause again unless it is a finishing blow, so a flurry does not stutter. Presses made during a pause (cast, dodge, aim lock, rune, interact, quick item, saved combination) are kept and played on the first live step. Runes come out in the order pressed, one a step, and a kept cast waits for the last of them, so a combination tapped out during a pause still makes its spell |
| Slow motion | Rule | After a finishing blow the world plays 3 steps in every 10, for 50 steps after the last monster and 80 after a knockout |
| Knockback and stagger | Rule (`monsters.ts`) | Monsters are really pushed, and can lose their wind-up. The mage and villagers only recoil on screen for now |
| Screen kick | Look | The view jumps 3, 4.5 or 6 pixels the way the hit travelled and settles in 14 steps, with a one-pixel shudder while a pause holds (not while the world stands still for an [exit](areas.md#the-crossing-and-its-circle)) |
| Flash and recoil | Look | Whoever was struck is drawn white, solid for 5 steps and then blinking, and shifted along the hit. The white copy is made on a scratch canvas. For what is not drawn through `actor` (a barrier's health bar), `recoil(id)` gives the shift in whole pixels and whether it flashes |
| Impact spark | Look | The toon bursts `hit-light` for a light hit, `hit-spark-<tag>` for the rest, plus `hit-ring` on the ground under a big one. A weak hit always gets the element's spark and the gold `weak-burst` on top; a resisted one gets only `resist-clink`, a small grey puff with a few dull chips. Burning's ticks get neither. Particles do not move during a pause, so the flash stays up for as long as the world stands still |
| Damage numbers | Look | Pop up in the UI font, larger for a higher tier, red when the mage is the one hurt. A weak hit's number is 10 sizes bigger and gold, under the gold chevrons (`mark_weak`); a resisted one's is 2 sizes smaller and grey (the kit's `resisted` colour), under a grey shield (`mark_resist`). A marked number starts 14 pixels higher (`MARKED_HIGHER`), so it and its mark stand clear of the health bar |
| Warnings | Rule and look | The wind-up state: the monster turns steadily redder until it strikes (drawn by `HitFeelView.actor` with a `glow`, on the same scratch canvas as the white flash), with a ring on the ground where a slam or a glob will land |
| A blocked hit | Look | A hit that bounced off a shell (`hit-blocked`) is not a `hit`: no tier, pause, kick, flash or number. `hitFeelView.ts` starts one `shell-clink` glint on the struck monster's body, once per monster per step however many effects the spell carried. `shell-clink` is a toon burst of white glints |

`noteHits` reads the step's `actor-hurt` events at the end of `stepMonsters`, so it sees spells, monster hits and the defenses' traps (`stepDefense` runs earlier in the step). A trap's hit is a `hit` like any other but never pauses the game, since the mage neither dealt nor took it.

**Trees.** A wind spell biting into a forest tree lands like a blow too (see [Wood cutting](wood-cutting.md)). It is not a hit on an actor, so `stepTimber` asks `pauseFor(world, tier)`, which starts the hit pause by the same rule as a hit (not within the gap after the last pause, unless tier 3) and returns the steps it holds the world: tier 1 for a cut and tier 2 for the felling stroke, and only when the mage made it. `hitFeelView.ts` answers `tree-cut` and `tree-felled` with the same looks as a hit of that tier: a tree drawn from its pictures flashes white and recoils the way it leans (`actor()` takes anything with an id and a place), while a tree's model shakes or falls in its place, a `hit-spark-wind` flies from the cut, the cuts so far pop up like a damage number ("1/3"), and the screen kicks when the step paused or the tree fell. `thud(dx, dy, tier)` kicks the screen for a blow that is nobody's: `WorldLooks.step` calls it at tier 2 when a felled tree's crown hits the ground.

**Knockout.** At zero HP the mage is not removed like other actors. `noteHits` drops his cast, reports `mage-down` and starts a 90-step timer; until it runs out `stepHitPause` hands the rest of the step an idle intent, and since he is not alive nothing targets him and he blocks nobody. Then he wakes with full HP at the area's start (or the nearest free ground) and `mage-woke` is reported. On a defense night a knockout loses the night (see [The defense night](defense-night.md)) and he lies there until the morning after (`feel.downFor` holds how long a knockout lasts, for the falling clip). Waking at the area's start is a placeholder: the design has him wake in the tower the next morning without some of what he gathered, which the day loop and the bag can do from `mage-woke`. He is drawn with his own `knockout` clip: he falls the way he was facing, once, and lies on its last frame until he wakes.
