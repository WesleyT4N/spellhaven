# Learning to cast

A new game teaches its magic through the villagers' first jobs. On day 1 four of them each ask for one small spell, so the mage has used every element by the time he sees his tower, and on day 2 Old Fen sets up targets that show what a shape is for. Wes decided both on cards (2026-12-23): all four elements on the first day, and the shapes at target practice with Old Fen, a target for each. Which places and numbers, and which villager has which element, are Claude's placeholders.

| Beat | Who asks | What it shows | Done when |
| --- | --- | --- | --- |
| `lantern` | Wick | Fire lights things | The lantern by the well is lit |
| `field` | Tobin | Water soaks, and a patch at a time | All six of his plots are wet |
| `boulder` | Isolde | Earth breaks rock, and one hit may not do | The boulder at the smithy's door has taken `BOULDER_BREAKS` (2) earth spells |
| `washing` | Maren | Wind blows and dries | The washing on the inn's line is dry |
| `practice` (day 2) | Old Fen | A bolt goes far and hits one thing, a spray is short and wide | The straw target is down to a bolt and the three dummies to one spray |

Three parts make a lesson. The job is a [request](requests.md) like any other, asked in talk. Its place in the day is a [story beat](story.md): `LESSONS` in `src/game/data/story.ts` pairs the two. The feature folder `src/features/primer/` (see [Features](features.md)) has the rest: the boulder and the targets, and the marker over the button to press next.

```mermaid
flowchart TD
  meet["beat 'meet': he says hello to all five.<br/>Four of them ask for a small spell as they do"] --> next{"nextLesson: the first of the day's<br/>LESSONS that is not over"}
  next -- "lantern, field, boulder or washing" --> cast["he casts the element.<br/>nextPress points at the button"]
  cast -- "the request ends" --> next
  next -- "all four are over" --> maren["beat 'ask-maren', and on to the tower"]
  maren -- "day 2" --> fen["beat 'practice': Old Fen asks,<br/>and his targets stand on the lawn"]
  fen --> bolt["straw target: a bolt"] & spray["three dummies: one spray"]
  bolt & spray -- "both deeds noted" --> done["request done, a heart from Fen"]
  done -. "two hearts, day 3 or later" .-> ring["Fen teaches Ring: its button<br/>is pointed out until it is cast"]
```

**Nothing is locked.** The jobs can be done in any order, before they are asked for or never. A beat is over when its job is, however it ended, and a night clears whatever is left of the day's. The jobs stay open for a few days after.

**The boulder** (`BOULDER_PROP`) stands before the smithy from the morning Isolde wants it gone until it is, or until the job runs out and she has seen to it herself, which is before the first raid. How many hits it has taken is the request's own count, so the save holds nothing more about it. One hit cracks it.

**Old Fen's targets** (`TARGETS`) stand on the lawn south-east of the square from when he has asked until that day ends. Any element does, since they are about the shape. The rules are in `stepTargets`:

| Hit | What happens |
| --- | --- |
| The straw target, by a bolt | It breaks and stays down (deed `target-bolt`) |
| The straw target, by anything else | It only shakes (`target-shaken`) |
| All three dummies, by one spell | They go down and stay down (deed `target-spray`) |
| One or two dummies | Those flop over and spring up again after `UP_AFTER` steps, unless somebody is standing there |

A target that is down blocks nothing and no aim bends to it. `world.primer.down` keeps each one: 0 standing, the steps until it springs up, or `FOR_GOOD`.

## Which button comes next

`nextPress(world)` in `rules/coach.ts` reads the World and says what to press now, and the view draws the story's gold marker over it. It has no words and no steps of its own, so it is right whatever he has done so far.

```mermaid
flowchart TD
  q["nextPress"] --> off{"not a guided game, knocked out,<br/>carrying furniture or a fight on?"}
  off -- yes --> none["nothing"]
  off -- no --> want{"a taken lesson's target<br/>within COACH_NEAR?"}
  want -- no --> fresh{"a shape just learned<br/>and not cast yet?"}
  fresh -- no --> none
  want -- yes --> staff{"staff in hand?"}
  fresh -- yes --> staff
  staff -- no --> s["its slot on the hotbar"]
  staff -- yes --> rune{"the right rune loaded?<br/>(any rune, for a target)"}
  rune -- no --> r["the rune"]
  rune -- yes --> shape{"in the shape wanted?"}
  shape -- no --> sh["the shape's button"]
  shape -- yes --> reach{"would it reach from here,<br/>the way he faces?"}
  reach -- no --> none2["nothing: he has to walk or turn"]
  reach -- yes --> c["cast"]
```

- When several things are near, the one he faces comes first, then the nearest.
- **With keys** the marker stands over the button of the HUD. Casting has no button there, so its key shows on a keycap over the card of the spell that is ready.
- **By touch** it stands over the rune and the cast button. A shape is picked by flicking the cast button, so for a shape that is not the spell's own the marker slides from the button to the shape's bubble, where the fan will have it (`fanBubble` in `src/scenes/hud.ts`), again and again. While the button is held it stands over the bubble.
- Over the straw target and the middle dummy hangs the picture of the shape it is for (`PrimerView.marks`), and the quest log shows the same pictures for the job.
- **A shape just learned** (Ring from Old Fen, Wall from the forest's rune stone) is kept in `world.primer.fresh` and pointed out until he casts it or the day ends.

**An older save.** The jobs of days that had begun before the lessons existed were never asked, so loading counts them as let go (see [Saves](saves.md)): the story goes past them, and the daily jobs that wait for them can come.

**How it looks and sounds.** The boulder cracks and breaks like the mine's rocks, with their effects and sounds. The straw target bursts, the dummies flop over and spring back, each with its own picture and sound (`src/features/primer/look/look.ts`). The pictures are PixelLab's and the sounds ElevenLabs', Claude's picks, not reviewed. See [ASSETS.md](../ASSETS.md).

**Trying it.** Jump to has a part of its own, Learning to cast: the whole first day from the square, one entry for each element, Old Fen's targets, and a shape just learned. In the dev script `lesson <beat>` puts a guided game back at a lesson and `learnt <shape>` teaches a shape (see [Playtest menus](playtest-tools.md)).
