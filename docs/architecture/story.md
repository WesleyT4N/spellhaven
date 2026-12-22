# The story and the first week

`src/game/story.ts` and the table `src/game/data/story.ts`. The table says what each beat points at; its words (the cards, the speeches, each beat's goal and hints, `LANTERN_GOALS` and the names the naming screen offers) come from the script (see [The script](script.md)). The story is a string of beats. One beat is current at a time (`world.story.beat`): it shows as the quest tracker's line (unless the player follows a request instead, see [The quest tracker and the quest log](quests.md)) with a marker over what it points at, and it ends when the thing it asks for happens. A beat never locks anything. Every one can be ignored, and a night clears whatever is left of the day's.

Only a world made by `newGame()` is guided, which is what the title screen's New game starts. A plain `newWorld()` has `story.guided` false: the town is already named, both rune slots are open and nothing in this section runs. Tests, `npm run sim` and the dev hook's `reset` use the plain world, so they start on the square as before.

The story changes the game in three ways. The mage starts a new game at noon on day 1, at the bottom of the south road, with all four runes and one rune slot (the second is the skill tree's first skill, see [Levels and the skill tree](skills.md)). The mage names the town (`world.story.town`, read with `townName`). And during the arrival two villagers walk ahead of him along `PATHS`: Maren from the road to the square, Wick along the west lane to the sign for the tower's hill.

```mermaid
flowchart TD
  ng["newGame: noon, the south road, four runes in one slot,<br/>Maren waiting up the road"] --> walk["the mage walks in by himself<br/>(storyIntent, ARRIVE_STEPS)"]
  walk --> arrive["arrive: talk to Maren"]
  arrive -- "storyTalk: her welcome" --> name["name: the naming screen<br/>(Act 'name', town-named)"]
  name --> fm["follow-maren: she leads to the square"]
  fm -- "she is at her day spot<br/>and he is beside her" --> meet["meet: talk to all five"]
  meet --> lan["lantern: Wick's request,<br/>the first spell"]
  lan -- "Wick's thanks" --> fw["follow-wick: he leads down the lane"]
  lan -- "no request or no Wick" --> tw
  fw -- "end of the lane, or the mage went on ahead" --> tw["tower: up the hill and in"]
  tw -- "inside: story-card 'home'" --> home["home: the bed"]
  home -- "day-started" --> days
  arrive & name & fm & meet & lan & fw & tw -. "a night passes: the arrival is over,<br/>the town keeps the name it has" .-> days
  days["days 2 to 7: DAYS lists each day's beats in order.<br/>2 board. 3 Fen's warning, forest, gather, make a defense.<br/>4 set one down, the first night. 5 bench, brew.<br/>6 set one down. 7 the second night"]
```

- **The step.** `storyIntent` swaps the keys for a walk north while a new game's walk into town lasts. `stepStory` runs right after the clock: it notices a new day (drops what is left, starts the day's first beat that still means something), takes the name the naming screen sent as `intent.act`, and moves the villager who is leading. `storyTalk` is called by `stepTalk` before a villager picks a line of their own. `storyAfter` runs after everything it watches and ends the current beat from the step's events (`gathered`, `repaired`, `defense-placed`, a `talk` and so on). It also keeps the tally the week's page shows, guided or not. The beats of a night (`AGAIN`: `place`, set a defense down, and `ready`, be there when it falls) come round with each night: every morning they are taken off the list of beats that are over, so day 6 asks for a defense again after day 4.
- **Leading.** `world.story.lead` names a path and the point the villager is walking to. `leading(world, id)` (in `villagers.ts`, which reads the path's villager from `PATHS`) tells `stepVillagers` to leave them alone meanwhile. A leader walks at `LEAD.speed`, stands and looks back when the mage is more than `LEAD.wait` behind, never steps into him, and at the end waits for him to come within `LEAD.near`. With the mage in another area the leader is simply put at the end of the walk. Maren's path ends on her day spot and Wick's starts on his (he walks back along it), so each is on their own route when released; `tests/story.ts` checks that and that every leg is clear.
- **Talking.** A story line is an ordinary `talk` event with `more`, the pages after the first, which the talk box reads one after another. A villager who speaks unasked (Maren once the town is named, at the square; Wick at the end of the lane) is the same event pushed by the story. Wick's thanks for the lantern has his offer to show the way added to it as one more page.
- **The name.** `cleanName` keeps letters, spaces, apostrophes and hyphens, a capital first, 2 to 14 long. The town is named once, in the `name` beat; a mage who sleeps before then leaves it `DEFAULT_TOWN`.
- **What the screen reads.** `objective(world)` gives the beat's line, its hint and the spots to mark (several while he is meeting the villagers). `wayTo(world, spot)` turns a spot in another area into the exit that starts the shortest way there. `scenes/questView.ts` shows the line in the quest tracker, and the quest log shows it with its hint. `scenes/storyView.ts` draws a gold marker bobbing over each spot and, when none is on screen, an arrow at the edge of the screen toward the nearest. `{n}` and `{of}` in the goal of `meet` become the count of villagers met (`fill`). `[action]` in a line becomes the key the player has set for it (`objectiveText` in `storyView.ts`, through `hintFor`), and a touch screen gets its own wording.
- **Pages.** The play scene opens a [cutscene](scenes.md#cutscenes) before a new game's first step (`CARDS.opening`: up from black on the mage on the road, along the road to Maren, then the town from above) and on the `story-card` event as he first steps into the tower (the room, the bench, the bed). While the beat is `name` and no overlay is open it puts up `overlays/nameTown.ts`, so a save made at that moment asks again on loading. The name can be typed, or picked from `TOWN_NAMES` with the arrows, which is how a touch screen does it.
- **The end of the week.** The day summary of a night that closes a week (`closesWeek`: day 7, 14 and so on, not the night of day 4 or 10) is followed by `overlays/weekSummary.ts`: requests done, hearts, spells found, monsters beaten and gold earned, and how the night went. The days go on after it.

![A new game: the mage on the south road with Maren waiting, the beat's line at the top and the marker over her](../media/story.png)

Placeholders: every line of text in the script and who says it, the hour and the road he arrives by, both paths, the suggested names, the hints, and the week page's rows. Events: `story-beat`, `town-named`, `story-card`.
