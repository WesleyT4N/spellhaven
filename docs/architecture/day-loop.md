# The day loop

`src/game/time.ts`, with the calendar it counts in in `src/game/calendar.ts`. The clock turns steps into game minutes: 25 steps are one minute (`STEPS_PER_MINUTE`), so a full day from 6 AM to 1 AM lasts 7 minutes 55 seconds of real time (`DAY_SECONDS`). While a defense night is on (`nightOn`), a minute takes 63 steps instead (`NIGHT_STEPS_PER_MINUTE`, read through `stepsPerMinute`): the night's waves are timed in game minutes, and this keeps the fight as long in real time as it was tuned (from 9 PM to 12:40 AM is at most 3 minutes 51 seconds, longer only while a raid's boss holds the clock at 12:39, see [The defense night](defense-night.md)). A defense day therefore lasts up to about 10 real minutes: a little over 6 until 9 PM, then the night. `world.time.minutes` counts from the midnight the day began on and runs past 1440 after midnight, so 1 AM is 1500. Nothing reads the real clock. The World is not stepped while an overlay is open, so the clock stops in every menu.

```mermaid
stateDiagram-v2
  [*] --> awake: new game, day 1 at 6 AM
  awake --> awake: each step, 25 steps to a game minute (63 on a defense night)
  awake --> night: sleep at the bed (day-ended, slept)
  awake --> night: the clock reaches 1 AM (day-ended, passed-out)
  night --> awake: slept, wake at 6 AM with full mana (day-started)
  night --> awake: passed out, wake at 10 AM with half mana (day-started, late)
```

The night is not a state the World is ever left in: `endDay` closes one day and sets up the next inside a single step, so a save never catches it half done. The next morning the mage is at home (the tower room's start spot, or the nearest free ground if someone is standing there), idle, with full health, with a full mana bar after sleeping or half of one after passing out, and every shot in flight is dropped. `day-ended` carries the gold and XP earned since dawn, which is what `dawnGold` and `dawnXp` are kept for.

`stepTime` runs first in the step, so every other system can read `day-started` in the step it happens and do its morning work there (a counter that ticks down overnight, a villager going back to work). For the time of day they read `world.time` through `phaseOf` (day, evening from 6 PM, night from 9 PM). The week is derived from the day count by `calendar.ts`: `dayOfWeek` and `weekOf`. A defense night comes every third day (`DEFENSE_EVERY`), the first on day 4 (`FIRST_DEFENSE_DAY`; day 1 is only the afternoon the mage arrives), so the nights fall on days 4, 7, 10 and so on. `isDefenseDay`, `daysToDefense` and `nightNumber` (which night a defense day's is, from 1) read that. Once the mage queen is gone none comes any more (`defense.over`), and every third evening is [supper in the square](the-supper.md) instead: `nightAhead` and the page between two days ask for that. `closesWeek` is true for a night that falls on a week's seventh day; the week's page follows only that one. Days keep counting after day 7.

Going to bed is an `Intent`: `sleep` is honoured only when a bed is within reach (`nearBed`), and not at all on a defense day until its night is over. That day is ended by `defense.ts` instead, through the same `endDay`, with the reason `defended` or `overrun`. The night the queen attacks is ended by [its own feature](the-last-attack.md) with the reason `dawn`, and that morning the mage is on the mountain and not at home. The player never presses it directly. Using the bed reports `interact`, the play scene opens the sleep question, and a yes puts `sleep` on the next step's intent.

**Resting until dusk.** On a defense day the bed offers a rest instead. `canRest` is true by the bed, on a day whose night is still to come, before 6 PM (`EVENING_START`), with the mage on his feet. The sleep question then reads "Lie down?" with "Rest until 6 PM", and a yes puts `rest` on the next step's intent. `stepTime` moves the clock straight to 6 PM, fills his health and mana, and reports `rested`; the play scene brings the screen up from black over 24 steps (`FADE_STEPS` in `play.ts`). The day goes on from there: the bell, dusk and the night. A hit pause keeps a `rest` press the way it keeps `sleep`. After 6 PM on that day the bed only shows a toast. The rest exists so the player can skip the hours between the morning and the evening of a defense day, when nothing else asks for them. That it fills health and mana is a placeholder.

```mermaid
sequenceDiagram
  participant P as Player
  participant S as PlayScene
  participant W as stepWorld
  participant G as saving.ts
  P->>S: E at the bed
  S->>W: Intent (interact)
  W-->>S: interact, use bed
  S->>S: push SleepOverlay
  P->>S: Sleep until morning
  S->>W: Intent (sleep)
  W-->>S: day-ended, day-started
  S->>G: saveGame(world), the new morning
  S->>S: push DaySummaryOverlay
  P->>S: Start day 2
```

Stand-ins and placeholders, none of them decided: the 6 AM start, the 10 AM late wake, the evening and night hours; sleeping is allowed at any hour; passing out restores health like sleep does. Game minutes pass too fast to read one by one, so the screen shows time in ten-minute steps (`ROUGH_MINUTES` in `calendar.ts`): the clock rounds down (`clockText(minutes, 10)`), and every countdown (the wait for a defense night, the brew timer on the HUD and at the bench) rounds up with `roughMinutes`, so it reads zero only once it is over. How the day looks is in `src/scenes/day.ts`: `skyColour(minutes)` is a colour that runs from a warm dawn through plain daylight to sunset and a blue night, which the [HD stage](hd-stage.md#lights-and-shadows) lights the world with, and the clock panel, top right, shows the day and the time in ten-minute steps (in red for the last hour). With touch buttons on screen it sits under the menu buttons; the HUD's list of taken requests starts under it (`clockBottom`). The tower's room is lit on the stage by lights of its own: the fire in the fireplace, which swells and sinks slowly with the World's step count and carries the room after dark, and a pool of daylight or moonlight under each window (see [Rooms on the stage](hd-stage.md#rooms-on-the-stage)). The room's two windows show the sky for the hour: `windowMix(minutes)` picks two of the four pictures in `assets/props/tower-window.png` (dawn, day, dusk and night) and how far to fade from the one to the other. Dawn is the whole picture at 6 AM, day from 7:30 AM to 5 PM, dusk at 7 PM and night from 9 PM, with fades between. The days left until the defense night are on the day's summary. The colours and the windows' hours are Claude's pick.
