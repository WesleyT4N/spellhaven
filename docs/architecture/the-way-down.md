# The way down to the mage queen

Once [the light burns on the tower's spire](raising-the-tower.md), it reaches the last mage's seal in the mine. The mage opens the seal, and the old stair under it leads straight into [the queen's hall](the-duel.md). Three rooms of puzzles and fights used to lie between the two; Wes had them taken out after playing them (2026-12-22). This is the second step of the design doc [Spellhaven: the last boss](https://claude.ai/artifact/4ZRhAkTTRgU2zuFoDHmB1w). It has a folder of its own, `src/features/descent/` (see [Features](features.md)): in `rules/` the numbers are `tables.ts`, the stair on the maps `stair.ts`, the step `descent.ts` and plain readers `reading.ts`; how it shows and sounds is `look/`, its dev tools `dev/tools.ts`. Every number and sound is Claude's placeholder.

```mermaid
flowchart TB
  light["the light burns on the spire<br/>and her seal is mended"] -- "he leaves the hill: way-shines" --> seal["mine, floor 5<br/>the seal under a beam of light"]
  seal -- "interact: way-opened" --> settles["the dust settles, and the last mage<br/>appears and tells the rest of her story"]
  settles --> stair["the old stair, open for good<br/>on floor 5 and on the mountain"]
  stair <--> hall["hall<br/>her monsters attack the town, and the duel"]
```

**The seal.** `wayShines` is true while the light burns, the seal is mended (`echo:old-seal`, see [The last mage's trail](trail.md)) and nobody has opened it. The first time the mage is anywhere but on the hill, a line at the top of the screen says where the light goes, and a marker hangs over the lift on the mountain. Until the seal is open the lift stops at floor 5, however deep he has been (`nextFloor` in the mine's rules). The interact key at the seal opens it.

**The stair.** From then on it stands both there and on the mountain, west of the mine's mouth, so nobody has to go through the mine twice. The mine and the mountain are not this feature's areas, so it hands in `stands` (`descentStands`), as the trail does. Both lead to the door of the queen's hall, and the hall's way out comes up on the mountain. For the first second and a half after the seal opens (`SETTLES`) the stair cannot be taken: the last mage appears beside it in that time and talks (`memory.old-way`, from the trail's view), and he would otherwise walk off before she does.

**The state.** `world.descent` holds whether he has been told, whether the seal is open, and the steps until the dust has settled.

**How it shows.** `DescentView` (`look/view.ts`) holds the beam on the seal and the air that comes up out of the stair, lights both, and hangs the marker over the lift. The effects are toon particles (`look/look.ts`).

**To try it.** The snapshot `way-seal` opens before the seal with the light on it. In the script language `way 0` lights the seal and `way 1` opens the stair (see [Verification tools](verification-tools.md)).
