# The night the queen attacks

While the mage is under the mountain on his way to [the mage queen](the-duel.md), all her monsters are at the town. Wes decided on a card (2026-12-22) that the town is never in danger while the player fights her, so the attack is only for show: he sees it begin, hears it over him, and finds everybody safe in the morning. It is the third step of the design doc [Spellhaven: the last boss](https://claude.ai/artifact/4ZRhAkTTRgU2zuFoDHmB1w). It has a folder of its own, `src/features/siege/` (see [Features](features.md)): in `rules/` the numbers are `tables.ts`, the step `siege.ts` and plain readers `reading.ts`; how it shows and sounds is `look/`, its dev tools `dev/tools.ts`. Every number, shot and sound is Claude's placeholder.

```mermaid
stateDiagram-v2
  before: "before"
  on: "on<br/>the day's clock stands still,<br/>thuds and dust below"
  dawn: "dawn<br/>the next morning, everybody<br/>still in the inn under the shield"
  opens: "opens<br/>they come out one by one"
  over: "over"
  [*] --> before
  before --> on: he goes down the old stair (siege-began)
  on --> before: he comes back up without beating her (siege-paused)
  on --> dawn: she is gone and he leaves her hall (siege-broke)
  dawn --> opens: he reaches the shield, or it is 10 AM (siege-ended)
  opens --> over: the last one is out (villager-out for each)
```

**When it is on.** `world.descent.below` is true from the moment he comes down the old stair from the mountain or the mine until he is back above ground; [the way down](the-way-down.md) keeps it. `stepSiege` reads that and whether the duel is won. The first time, he looks in on the town. If he comes back up without beating her the monsters draw back, and they are there again the next time: a line at the top of the screen says each. While it is on the clock stands still (`holdsClock`), so however long he takes nothing is lost, and nothing in the town is touched. A knock-out below wakes him in the room he fell in, so the attack goes on.

**The morning after.** As he leaves the hall after she is gone, the night is over: `endDay` closes the day with the reason `dawn` and puts him before the old stair on the mountain at 6 AM. If that day had a raid still to come, this was it. Everybody is in the inn (`shelterAll`), the shield stands over it, a marker hangs over the door, and no music plays. When he comes up to the shield in front of the inn (`NEAR`) it goes down, and they come out one after another and walk to where they are by day (`walkBack` in `gossip.ts`). If he stays away it happens by itself at 10 AM.

**The two looks in.** `gathers` and `breaks` (`look/visions.ts`) are visions (see [A look in on somewhere else](scenes.md#a-look-in-on-somewhere-else)): his own town, as he has built it, in a stand-in World that is thrown away afterwards. In the first the monsters of a great raid stand at the east gate, the shield opens over the inn, and they hit it to no effect. It shows the shield whole whether or not he charged the four stones that day. In the second they stop, look at each other and walk off through the gates. `SiegeView` hands them to the play scene (`takeVision`).

**Below.** Every 11 to 19 seconds a thud comes down through the rock, with a small kick of the screen and dust falling round him, but not over a fight of his own.

**The state.** `world.siege` holds the phase, whether he has seen it begin, and the steps until the next villager comes out. It goes through a save at any point.

**Not here yet.** The raids on the town still come round every third night afterwards. That they stop for good, which Wes also decided, comes with the ending (see [Not here yet](not-here-yet.md)). Nobody has listened to the five sounds.

**To try it.** The snapshots `siege-begins`, `siege-ends` and `siege-dawn` open before the old stair, in the hall with her gone, and on the mountain the morning after. In the script language `siege <before|on|won|dawn|over>` puts it at any stage (see [Verification tools](verification-tools.md)).
