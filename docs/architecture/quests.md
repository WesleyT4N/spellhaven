# The quest tracker and the quest log

`src/scenes/questView.ts` and `src/scenes/overlays/requests.ts` (the side that shows one request is `requestDetail.ts` beside it, which the request board uses too), with one field in the rules: `world.requests.tracked`. Decided by Wes (2026-12-17): the play screen shows one quest at a time, with no line of instructions at the top of the screen. How to do a story goal is written only in the quest log.

```mermaid
flowchart LR
  log["Quest log (R)<br/>QuestLogOverlay: confirm, a second tap<br/>or the follow button follows the picked quest"] -- "id ('' for the story)<br/>queued by the play scene" --> intent["intent.track"]
  intent --> rules["stepRequests:<br/>requests.tracked = that request if taken and open,<br/>null for the story or the one already followed<br/>(quest-tracked)"]
  ends["a request ends<br/>(done, spoiled, ran out, closed)"] --> null["requests.tracked = null"]
  rules --> cur["currentQuest(world)"]
  null --> cur
  cur --> pick{"which quest?"}
  pick -- "a request is followed" --> req["that request: pin, title, n/of"]
  pick -- "else a story goal today" --> story["objective(): gold marker, goal"]
  pick -- "else" --> first["the first request taken"]
  req --> panel["panel under the clock"]
  story --> panel
  first --> panel
  done["QuestTracker.update after each step:<br/>the quest on show paid out, or the story's beat<br/>moved on within the day"] -- "seal, faded out over 2 s;<br/>a story goal rings request-done" --> panel
```

- **One quest.** `currentQuest(world)` is the request the player follows, or else the story's current goal (`objective`, see [The story and the first week](story.md)), or else, with no goal today or in a plain world, the first request taken. A request with several parts shows `done/of`. The panel sits under the clock, right-aligned and as wide as its line, with the story's gold marker, or a pin for a request.
- **Following a request.** `world.requests.tracked` is the id of the request followed, or null for the story. The quest log hands a choice to the play scene, which presses it as `intent.track` on the next step, as the board does with `intent.take`; `stepRequests` checks it (only a taken, open request can be followed; choosing the one followed, or the story, goes back to null) and reports `quest-tracked`. A request that ends goes back to null in `end`. The log keeps its own copy of the choice until the World has heard of it, and `currentQuest(world, tracked)` answers for that copy.
- **A quest just done.** `QuestTracker` belongs to the play scene and is not saved, like the toasts. After each step it compares the quest on show with the one before: a request whose `request-done` came this step, or a story beat that moved on within the same day, stays on the panel with a seal and muted words for two seconds, fading over the last part. A story goal done is heard as `request-done` (the request's own event already plays it for a request). A goal that the night cleared, and a request that ran out or was spoiled, just goes.
- **The quest log.** `logEntries(world)` lists the story's goal first with its how-to line (`objectiveText`, the touch form on a touch screen), then the requests taken, then those that have ended. The quest on show in the tracker has the gold marker beside it. Decided by Wes (2026-12-18): the log uses icons and numbers wherever they say it as well as words, and text only for what is best as text (a quest's title, the villager's note, the story's goal and how-to). So a request's side shows the face of who asked (their standing frame in the portrait frame), a moon with the days left (red on the last day; a quest ending today also has the moon at the end of its row in the list), the note, the ways to do it as a row of icons (`questWays(goal)`: a rune tile for a spell's tag, healing as water and earth, a thing to bring as its icon, a monster to beat as its picture, `×n` for a part asked n times, `+` between the parts of one way and `/` between ways; a prop's `stage` goal shows the tag named by its `by`), a bar with `done/of`, and the reward as icons with numbers (gold, the things given, hearts). An ended quest shows a seal (done) or an empty heart in place of the moon. The header has an X button that closes the log and the side a button with the gold marker that follows the quest; with a keyboard each has a keycap with its key (Esc, the use key) on its corner, and there is no written hint. The list shows ten quests at a time; a longer one scrolls (`top` is the first shown) and has a thin bar down its right side. The keys move the choice and the list follows it, the mouse wheel scrolls it, and a finger or the mouse pressed on the list and slid up or down more than `SLIDE` (5) pixels drags it; a press let go without sliding is a tap on a quest, which picks it (or follows it, if it was picked).
