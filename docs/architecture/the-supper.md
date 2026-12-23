# Supper in the square

What the mage queen's end leads to, and the last scene of the story. Wes decided on cards (2026-12-22) that the attacks on the town stop for good once she is gone, that she is gone for good too, and that what every third night becomes is supper in the town square: everybody eats together by lantern light and talks about what the player did. It is the fourth step of the design doc [Spellhaven: the last boss](https://claude.ai/artifact/4ZRhAkTTRgU2zuFoDHmB1w). It has a folder of its own, `src/features/supper/` (see [Features](features.md)): in `rules/` the hours, places and talks are `tables.ts`, what stands on the square `stands.ts`, what is said `talk.ts`, the step `supper.ts` and plain readers `reading.ts`; how it shows and sounds is `look/`, its dev tools `dev/tools.ts`. Every hour, place, number, line and sound is Claude's placeholder.

```mermaid
stateDiagram-v2
  none: "none<br/>no supper today, or not yet"
  laid: "laid<br/>the table and four lanterns<br/>are carried out, piece by piece"
  on: "on<br/>everybody walks to the table<br/>and waits for him"
  eats: "eats<br/>the scene"
  done: "done<br/>they walk home, the table<br/>stays out until morning"
  [*] --> none
  none --> laid: 5 PM on a supper's day (supper-laid)
  laid --> on: 6 PM, all of it out (supper-bell)
  on --> eats: he sits down with them (supper-began)
  on --> done: 10 PM without him (supper-ended)
  eats --> done: the next step, 9 PM at the earliest (supper-ended)
  done --> none: a new day
```

**The end of the attacks.** `world.defense.over` is set as he leaves the queen's hall after she is gone (see [The night the queen attacks](the-last-attack.md)). From then on no defense night comes: `nightAhead` is false for good, so there is no bell, no sign of a night and no rest until dusk. The defenses still standing in the town are back in his pack and are for [the mine](mine.md) now, Old Fen no longer asks for the gates to be warded, the four stones are gone from the tower's hill, by day the villagers say their `peace` lines in place of `day`, and the page between two days says when the next supper is.

**Which days.** The first supper is the day everybody has come out of the inn, or the day after if it is past 5 PM by then, and there is one every third day from it (`isSupperDay`). On the way to the first, whoever has the word (`HOSTS`: Maren, or the next of them who lives) asks him to it as he comes near, in a cutscene like the last mage's. Nothing is lost by missing one: the last scene waits for the first supper he sits down to.

**The evening.** At 5 PM a line at the top of the screen says the table is coming out. If he is on the square he sees each piece set down with a thud; a piece waits while somebody stands where it goes. What else stands there on other days, such as a street lamp or the travellers, is moved aside meanwhile (`ASIDE`). At 6 PM the inn's bell rings and the villagers leave their evening for the table: `keeps` hands them over, so their own day and their [gossip](memory.md) leave them alone. The hurt stay at home. He sits down with the interact key at the table. It fills his health and mana and gives 20 friendship points with everybody there, and the clock goes on to 9 PM. If he stays away they go home at 10 PM.

**The lanterns** are the four stones that fed the shield. Each asks for a spell of its own element, and one that is lit burns for the night. With all four lit before he sits down, everybody there likes him 10 points more. Whichever he left dark is lit anyway once he sits down.

**What is said.** The first supper (`FIRST`) is always the same but for who is there, with a line for the dead if there are any. A later one opens and closes with a line of the story's, one of eight each; up to two villagers bring up what they saw or heard him do, the same news they would give him by day (`newsTalk`); and one of twelve talks among themselves follows (`CHATS`), in order, leaving out any that needs somebody who is not there.

```mermaid
flowchart LR
  sit["he sits down<br/>supper-began, with the lines"] --> film["SupperView.takeFilm<br/>a Film: lines, speakers, shots"]
  film --> scene["SpokenOverlay<br/>the camera goes to whoever speaks,<br/>the others eat on"]
  scene -- "the first supper" --> page["EndingOverlay, the last page:<br/>the game's name, a thank you,<br/>and four numbers"]
  scene -- "every later one" --> town["back on the square,<br/>9 PM"]
  page -- "Stay a while" --> town
```

**The last page** (`look/ending.ts`) shows the days he has been there, the requests he finished, the monsters he beat and the hearts he has with everybody. Its button goes back to the game, which goes on.

**How it shows.** `SupperView` (`look/view.ts`) hangs the "!" over whoever wants to ask him and later over his empty seat, and the rune over each dark lantern near him, and lights the candles and the lanterns. The villagers eat with a clip of their own (`eat` in `villagers.json`), each in their own time. How the scene is made is in [Scenes, overlays and HUD](scenes.md#cutscenes).

**The state.** `world.supper` holds the day of the first supper, whether he has been asked, how many he has sat down to, what stands on the square, the phase, which lanterns are lit and which talk is next.

**Stand-ins.** The mage has no eating clip at a table: he sits with them in his standing pose. Nobody has listened to the two new sounds.

**To try it.** The snapshots `supper-asks`, `supper-lamps`, `supper-first` (the last scene) and `supper-later`, and in the script language `supper <first|later|off>` (see [Verification tools](verification-tools.md)).
