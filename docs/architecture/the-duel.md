# The duel with the mage queen

The last boss: a queen from long ago who built the mage's tower, and wants it back. She stands before her throne in a hall deep under the mountain, with four magic stones circling her. Wes decided what she is on cards (2026-12-22): an evil mage from long ago, who sends the monsters to take back a stolen tower, looks like a queen with four magic stones, is beaten by blocking her spells with the opposite element, and is gone for good afterwards. The whole ending is in the design doc [Spellhaven: the last boss](https://claude.ai/artifact/4ZRhAkTTRgU2zuFoDHmB1w), of which this is the first step; [the way down to her](the-way-down.md) is the second. It has a folder of its own, `src/features/queen/` (see [Features](features.md)): in `rules/` the tables are `tables.ts`, the hall `hall.ts`, the duel `duel.ts`, her spells once they have left her `spells.ts` and plain readers `reading.ts`; how it shows and sounds is `look/`, its dev tools `dev/`. Every number and sound is Claude's placeholder.

The mage comes down the old stair to the door of her hall, and the way out comes up on the mountain. On the floor inside lies what the last mage drew there: which element stops which. While he is in the hall her monsters are at the town (see [The night the queen attacks](the-last-attack.md)). The ending is still to be built (see [Not here yet](not-here-yet.md)).

```mermaid
stateDiagram-v2
  state "waits: before her throne" as waits
  state "asks: she wants her tower back, the door shuts" as asks
  state "over: she is gone for good" as over
  [*] --> waits
  waits --> asks: he comes up to her, or hits her (queen-asks)
  asks --> fight: queen-asks is over (duel-began)
  state fight {
    state "glide: to another spot" as glide
    state "warn: a stone lights up" as warn
    state "cast: the spell leaves her" as cast
    state "flinch: that one was broken" as flinch
    state "open: down, with no guard" as open
    state "wake: a new stage" as wake
    [*] --> glide
    glide --> warn: queen-warns
    warn --> cast: nobody answered (queen-cast)
    warn --> flinch: the opposite element lands (queen-broken)
    flinch --> warn: spells left in the row
    cast --> warn: spells left in the row
    cast --> glide: the row is over, none broken
    flinch --> open: the row is over (queen-open)
    open --> glide: she stands up (queen-rose)
    glide --> wake: a quarter of her health gone (queen-stage)
    wake --> glide
  }
  fight --> waits: he is knocked out, or gone
  fight --> over: her health runs out (duel-won)
```

**Blocking.** Each spell is warned of three ways at once: its stone rises over her head and lights up with its carved sign, a ring round it runs out in the element's colour, and it has a note of its own. While the stone is lit, any spell of the opposite element that lands on her breaks hers, whatever its shape: water against fire, earth against wind, and the other way round (`OPPOSITE`). A broken spell gives back the mana it cost, so answering her is never what empties him. What two lasting states make of each other is no answer.

**Her guard.** She takes half of every hit (`guardShare`, through the hook `takes` of `FeatureContent`), and no element is worse for her than another (`weak: null` in her row). After a row of spells in which he broke at least one she sinks down, open, and then hits do all they can. The more of the row he broke, the longer she stays down.

**The stages.** `STAGES` has four, one for each quarter of her 400 HP. She goes on to the one her health calls for once she is done with what she is at.

| Stage | Stones that light | Spells in a row | Warning | Open for, by how many were broken |
| --- | --- | --- | --- | --- |
| 1 | fire, water | 1 | 2.5 s | 3.5 s for one |
| 2, from 75% | all four | 1 | 2 s | 3.5 s for one |
| 3, from 50% | all four | 2 | 2 s | 2.5 s, 5.5 s |
| 4, from 25% | all four | 3 | 1.5 s | 1.5 s for none, then 3, 4.5 and 6 s |

**Her spells.** Each can be dodged by walking, and a dodge carries him through any of them. They live in `world.duel.spells` until they land or run out, go through the one effect pipeline, and leave no lasting state on him.

| Stone | What leaves her | Getting out of its way |
| --- | --- | --- |
| Fire | Five fireballs in a fan, 12 damage each | Step between two of them, or behind a pillar or a wall of his own |
| Water | A wave across the whole hall with one gap in it, 18 damage and a push | Walk to the gap, always a few steps away from him |
| Earth | Five rings on the floor, one after another where he stands, and spikes in each 0.75 s later, 16 damage | Keep walking |
| Wind | Three whirlwinds that come after him for 4 s, 8 damage and a push | Walk: they are slower than he is and turn slowly |

**What it costs to lose.** What a knock-out costs anywhere: he wakes by the door of the hall with full health. She is back before her throne with all of hers (`settleHer`), and asks again without her speech. The day's clock stands still while the door is shut (`holdsClock`), so nobody passes out in the middle of it. A real player is meant to need two to three minutes: `Duelist` (`dev/player.ts`), a player made of code who answers a little over half a second after a stone lights, takes 2:04 to 2:42 on six seeds.

**Her end.** When her health runs out the four stones crack one after another and drop, she comes apart into pale dust, and the hall is quiet with the way out open. `world.duel.phase` stays `over`, in the save too. When he leaves the hall it is morning (see [The night the queen attacks](the-last-attack.md)), and no monster comes to the town again (see [Supper in the square](the-supper.md)).

**The state.** `world.duel` holds the phase, what she is doing and for how long (`act`, `actT`), the stage, the stone that is lit, the row so far, and her spells on their way. Her actor is a monster with the row `mage-queen`, marked `own`: `stepMonsters` leaves it alone, and `stepDuel` moves her, as the feature's `foes` step just before it. Her actor's state is the name of the clip she shows (see [Monsters](monsters.md)).

**How it shows.** `QueenView` (`look/view.ts`) draws the stones going round her as sprites on the stage, and what is made out of whole shapes: the bank of her wave, the spikes, and the whirlwinds' two bands of wind. The rest are toon particles (`look/look.ts`). While they fight the camera leans from the mage toward her (`gaze`), as far as keeps him well on the screen. Her health is at the top of the screen where a raid's boss has its bar, with a notch where each stage begins, and a badge under it shows the lit stone's rune and how long is left, for when she is off the screen. The first time, she speaks in a [cutscene](scenes.md#cutscenes) as the last mage does, but solid (`actor` of `MemoryScene`): her lines are `queen.asks` in the [script](script.md). The hall has no music until the duel begins, and none after it (`track`), only its fires.

**To try it.** The snapshot `queen` opens in the hall with every shape, both rune slots and potions. In the script language `area hall` starts the duel over from the beginning, and `queen <1-4>` leaves her only the health a stage starts with (see [Verification tools](verification-tools.md)).
