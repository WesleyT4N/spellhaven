# The town's memory and gossip

Picked by Wes (2026-12-21): villagers see what the mage's magic did, tell each other, and ask for help with things that really happened. `src/game/memory.ts` keeps what happened and who knows of it, `src/game/gossip.ts` carries it from one villager to the next, and `src/game/mischief.ts` lets magic change the town's own things. The tables are `data/deeds.ts` (what can be remembered), `data/asks.ts` (what villagers ask because of it) and `data/mischief.ts` (which spell does what to which prop). It runs in a game started from New game (`world.memory.gossips`), and never during the arrival; a plain `newWorld` only keeps the record, as with daily jobs.

```mermaid
flowchart TD
  sp["The mage's spell lands on<br/>the washing, the hearth, the forge ..."] --> mi["stepMischief<br/>the prop changes"]
  ev["The step's events: a villager soaked or healed,<br/>a request done, a monster beaten, a tree felled,<br/>a deeper floor, a night held or lost,<br/>a building raised, a newcomer settled"] --> sm["stepMemory"]
  mi --> rem["remember(world, events, deed, at)"]
  sm --> rem
  rem --> mem[("world.memory<br/>happened, tally, knows")]
  rem -- "whoever stands near (SEES)" --> ex["exclaim<br/>the nearest calls out (witnessed)"]
  sm -- "as he comes back to town,<br/>or the next morning" --> fo["findOut<br/>the deed's finder works it out"] --> mem
  mem --> go["stepGossip<br/>somebody with news walks over and tells it<br/>(gossip, gossip-reply)"]
  go -- "learn: one more telling (hops),<br/>so a bigger number" --> mem
  mem --> nt["newsTalk (talk.ts)<br/>brought up when the mage talks to them"]
  mem --> ask["askBecause<br/>a request made because of it"]
```

- **What is kept.** `happened` is the last `KEEP` (40) happenings, each with its deed, who it was done to, when, where and how many times over. The same deed to the same one on the same day adds to the last. `tally` counts every deed for all time, in all and per villager or kind of monster. `knows` is what each villager knows, from whom (`saw`, `found` or a villager's id), and after how many tellings.
- **For another system.** Call `remember` with a deed's id to put something in the town's memory, and read it back with `timesDone(world, deed, about?)` or `recent(world, deed?)`. A new deed is a row in `DEED_TABLE` and its lines in the script. The growing town's are `raised-building` and `newcomer-settled`, which `stepMemory` remembers from its events; the one they are about may be a newcomer, whose name comes from the feature (`featureName`).
- **Seeing it.** Whoever is within `SEES` (290 pixels, about nine tiles) knows at once, and the nearest of them turns and calls out. A defense night is known to all, since everyone was in the inn. What nobody saw is found out by the deed's `finder`: Fen the monsters, Wick the felled trees and raised buildings, Isolde the mine, Maren the newcomers, and each owner their own things.
- **Passing it on.** From 7 AM to 5:20 PM up to two villagers at a time leave their work to tell somebody who has not heard. The walk goes round what stands in the way (`wayTo` in `defense/field.ts`), and round the mage if he stands within `GOSSIP.sees` pixels. The other answers, tells one thing back, and as they part each knows all the other did. Isolde never leaves her forge for it. Maren and Wick share theirs at supper. With the mage out of town the walk only takes its time.
- **The numbers grow** (Wes's pick): `toldCount` gives a villager who saw it the true number, and three, then five times as many after one and two tellings. Who did what stays true.
- **Mistakes are only teased about** (Wes's pick): no ask waits for one and no friendship is lost. Whatever the mage's magic spoiled is put right overnight (`mended`).
- **Asks.** A row of `ASKS` waits for a deed to reach its villager and then opens a request of its own (`asked-<id>`), worded by whether they saw it or who told them. At most three are open at once, one a villager, and the same one waits five days before it comes again. They come first and the written daily jobs fill the rest of the morning's two (see [Daily jobs](requests.md#daily-jobs)).

On screen, what is called out and told shows over the speaker's head (`scenes/remarks.ts`, see [Villagers and talk](villagers.md)).

**Walking back.** `walkBack` sends any villager to their daytime spot by the same steps as the way home from a visit. The morning after [the night the queen attacks](the-last-attack.md) they leave the inn that way, and after [supper in the square](the-supper.md) they walk to where they spend the evening the same way.

To try it: the snapshot `gossip` (see [Playtest menus](playtest-tools.md)), and the script command `recall <deed> [about] [count]`, which puts a deed in the town's memory where the mage stands.

Placeholders, all Claude's picks: every number and hour, which deeds there are and who finds them out, who asks what and what it pays, and every line.
