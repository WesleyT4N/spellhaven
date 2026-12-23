# The last mage's trail

The mage who had the tower before this one left some of her spells running, as lessons for whoever came next. The mage finds them round the map, undoes each by casting the same spell back at it, and she appears there as a memory and talks. Wes decided the story and the way it plays on four cards (2026-12-21): she died old and at peace, she was brilliant and impatient, the monsters come from below the mine, where she kept something old shut in, and an old spell is undone by the same spell. It has a folder of its own, `src/features/trail/` (see [Features](features.md)): in `rules/` the table is `tables.ts`, how the old spells stand on the maps `echoes.ts`, and the step `trail.ts`; how it looks and sounds is `look/`, its dev tools `dev.ts`. The places, the spells and the XP are Claude's placeholders.

**The five.** Each is a row of `ECHOES`: the area and the spot, the runes and the shape she cast, where its parts stand, and the box it blocks. The first four are one for each element and one for each shape, and the first two need only the shapes a new game knows. The fifth waits far below.

| Old spell | Where | What undoes it |
| --- | --- | --- |
| `old-fire` | The hill, between the tower and its pond | A fire Bolt |
| `old-wind` | The forest, at the end of the footpath by the pond | A wind Spray |
| `old-wall` | The beach's flats: dry sand in the morning, in the sea by evening | An earth Wall |
| `old-seal` | The mine, floor 5, beside the way in on every layout | A water Ring, which mends it |
| `old-camp` | Her camp under the seal, on [the way down to the mage queen](the-way-down.md) | An earth Ring, which finishes it |

The first three are lessons, gone once undone. The fourth is her seal over a crack in the ground, fading since she died: the same spell mends it and it stays. Once the light burns on the tower's spire the mended seal can be opened, and then it is gone. The fifth she never finished, so only half its parts stand (`half`).

```mermaid
flowchart LR
  rows["ECHOES<br/>rules/tables.ts"] --> stands["echoArea: a prop with a box<br/>on the area, through content.ts"]
  stands -- "areaIn (here.ts)" --> land["the mage's spell lands on it<br/>effect-landed"]
  land --> step["stepTrail (from stepFeatures)<br/>matchOf: runes and shape"]
  step -- "not the same" --> struck["echo-struck"]
  step -- "the same" --> answered["echo-answered, and XP<br/>echo:id in world.story.done"]
  struck --> marks["TrailView.marks: the elements he cast at his feet,<br/>the right ones lit, the wrong ones struck through"]
  answered --> memory["TrailView.takeMemory"] --> scene["MemoryOverlay: she appears and talks<br/>memory.id in the script"]
```

**On the maps.** An old spell is a prop with no picture, which blocks the way and which spells land on. The areas are not the trail's own, so it hands in `stands` (`content.ts`): `areaIn` gives every area through it, and `echoArea` adds the props of the ones that stand there in this World. It keeps the areas it makes, so the same ones on the same area give the same `Area`. In the mine the spot counts from where the mage comes in, since every visit lays the floor out afresh; `tests/trail.ts` tries 200 layouts.

**Answering.** `stepTrail` reads the step's events for the mage's own spells landing on an old one (a Spray, a Ring or a Wall lands as it is cast, a Bolt where it bursts) and compares the cast with the row in `matchOf`. It is the same spell only with the same runes, no more and no fewer, in the same shape. An answered one is kept as `echo:<id>` in `world.story.done`, with the story's finished beats, so the save needed no new slot and no new version.

**How it looks.** `TrailView` (`look/view.ts`) is the trail's view, which the play scene asks each step (`src/features/views.ts`). It draws the wind, the wall and the seal's ring out of the pillars their element's Wall makes, laid out in the shape she cast, with old magic drifting off them; the ball of fire, the crack and the mended seal have effects of their own in `look/look.ts`. Before the seal is mended every other pillar of its ring is missing, and so is every other one of the spell in her camp. The answer at his feet shows the elements he cast and leaves the shape out: that a shape is wrong he has to see from the old spell itself. It is `answerMark` (`src/scenes/answerMark.ts`).

**Her scenes.** About a second after an old spell is answered the view hands the play scene a `MemoryScene`: where she stands, her lines, her voice how she is drawn and her face for the portrait. `MemoryOverlay` (`src/scenes/overlays/cutscene.ts`) plays it as a [cutscene](scenes.md#cutscenes): the camera goes to the two of them, then closer to her from one side and the other, a shot for each line. The lines type out in her babble voice in the talk box's frame, her portrait beside them (it has no name: the mage does not know it). She is pale and see-through, talks with a hand going, and taps a foot while she waits for the line to be read. The World stands still meanwhile, but the effects go on. A `MemoryScene` with an `actor` is no memory but somebody who is there, drawn solid: [the mage queen](the-duel.md) speaks that way. What she says is `memory.<id>` in the [script](script.md).
