# The way down to the mage queen

Once [the light burns on the tower's spire](raising-the-tower.md), it reaches the last mage's seal in the mine. The mage opens the seal, and under it three rooms lead one after another to [the queen's hall](the-duel.md). Wes decided on a card (2026-12-22) that the way to her is a few rooms made by hand, each a puzzle or a fight of its own and the same every time. What is in them comes from the design doc [Spellhaven: the last boss](https://claude.ai/artifact/4ZRhAkTTRgU2zuFoDHmB1w), of which this is the second step. It has a folder of its own, `src/features/descent/` (see [Features](features.md)): in `rules/` the tables are `tables.ts`, the rooms' ground and props `rooms.ts`, the step `descent.ts` and plain readers `reading.ts`; how it shows and sounds is `look/`, its dev tools `dev/tools.ts`. Every number and sound is Claude's placeholder.

```mermaid
flowchart TB
  light["the light burns on the spire<br/>and her seal is mended"] -- "he leaves the hill: way-shines" --> seal["mine, floor 5<br/>the seal under a beam of light"]
  seal -- "interact: way-opened" --> stair["the old stair, open for good<br/>on floor 5 and on the mountain"]
  stair --> camp["camp<br/>her half-finished earth Ring"]
  camp -- "an earth Ring: echo-answered, slab-opened" --> stones
  subgraph stones ["four-stones: any element, one shape each"]
    direction LR
    gap["a gap<br/>Bolt at the orb beyond"] --> crowd["six small stones<br/>Ring from their middle"] --> roots["a wall of roots<br/>Spray"] --> stream["a stream<br/>Wall across it"]
  end
  stones --> gallery["gallery<br/>three waves, weak to wind,<br/>then fire, then water"]
  gallery -- "won: slab-opened" --> hall["hall<br/>the duel"]
```

**The seal.** `wayShines` is true while the light burns, the seal is mended (`echo:old-seal`, see [The last mage's trail](trail.md)) and nobody has opened it. The first time the mage is anywhere but on the hill, a line at the top of the screen says where the light goes, and a marker hangs over the lift on the mountain. Until the seal is open the lift stops at floor 5, however deep he has been (`nextFloor` in the mine's rules). The interact key at the seal opens it, and from then on the stair stands both there and on the mountain, west of the mine's mouth, so nobody has to go through the mine twice. The mine and the mountain are not this feature's areas, so it hands in `stands` (`descentStands`), as the trail does.

**The camp.** Where the last mage lived for a month and gave up. Her last spell stands before a stone slab, a Ring of earth with only half its parts there. It is the fifth row of the trail's `ECHOES`, so the same spell finishes it, by the trail's own rules, and she tells the rest of the story (`memory.old-camp`). `campOpen` reads that she is answered, and the slab goes up. The chalk on the floor shows which element stops which, for the duel. If the mage never burned the forest's rune stone bare, a slate beside the slab teaches him the Wall, which the next room needs.

**The four stones' room.** Four trials in one long cave, each of which gives way to one shape, whatever it is made of (`WANTS`). `stepTrials` reads which of a trial's props the mage's own spells landed on. The gap is terrain of its own that shots cross and nobody stands on (`gap`, see [Areas](areas.md)). The small stones have to ring in one cast: a Ring that reaches only some of them reports `stones-rang`. A spell of another shape reports `trial-struck`, and its shape shows at his feet, struck through (`answerMark` in `src/scenes/answerMark.ts`, which the trail's answers use too).

**The gallery.** The fight starts as he walks up the room (`FIGHT_LINE`). Two rune stones by the door light with the element the wave is weak to (`wave-near`), with the note the queen's stone of that element has, and the wave comes a second and a half later (`wave-came`). The next begins when the last monster of one is beaten. Its monsters are the mine's and the raids', all weak to the element shown, and they always come for him: each step makes where he stands their home. If he leaves or is knocked out the wave is taken off and the fight starts over from the first, and he wakes at the way in. The day's clock stands still while it is on (`holdsClock`).

**The attack meanwhile.** `world.descent.below` is true from the moment he comes down the old stair, from the mountain or the mine, until he is above ground again. While it is, her monsters are at the town, for show (see [The night the queen attacks](the-last-attack.md)).

**The state.** `world.descent` holds whether he has been told, whether the seal is open, which trials have given way, whether the gallery is won, and the wave that is on. A room is made once for each state it can be in and kept, and `areaIn` picks which. What has given way stays that way, in the save too. For whatever reads the areas without a World, `ROOMS` has them with every way open.

**How it shows.** The rooms are lit as the dead of night (`dark`). `DescentView` (`look/view.ts`) draws what moves as a whole when something gives way: a slab going up behind its lintel, the bridge's blocks dropping in one by one, the roots sinking into the floor, the stones that dam the stream. The camera leans to the gallery's stones as they light (`gaze`). The rest are toon particles (`look/look.ts`). The rooms play the mine's music, and the fight the defense night's.

**Not here yet.** The ending is still to be built, and the town's raids still come round every third night after it (see [Not here yet](not-here-yet.md)).

**To try it.** The snapshots `way-seal`, `way-camp`, `way-stones` and `way-gallery` open before the seal and in each room. In the script language `way <0-6>` opens the way that far (see [Verification tools](verification-tools.md)).
