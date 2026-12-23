# The weather

Picked by Wes (2026-12-21): weather that comes by itself, a contraption unlocked late that makes tomorrow's from the spells cast into it, and weather that helps and hinders both sides in a fight. Each day has one sky: clear, rain, fog or a thunderstorm. `src/game/weather.ts` changes it, `src/game/sky.ts` is what every other rule reads it through, and `src/game/data/skies.ts` holds the skies and every number.

- **A day ahead.** `world.weather.today` holds from the morning until the mage is asleep. `coming` is what the next day brings by itself, drawn as the day begins; the first three days are clear and the first raid is never stormy. A plain test world has no weather of its own (`natural: false`). `forecast(world)` is what will really come: what the stormglass holds, or else `coming`. The weather rolls its own dice (`world.weather.rng`), so a clear day plays exactly as a day with no weather would.
- **The stormglass.** A [tower upgrade](tower-upgrades.md) that stands on the tower's top floor (`areas/towerTop.ts`), and can be ordered once that floor is open. A spell that lands on it leaves its elements in the glass until the day ends (`charge`), and `skyOf` reads them: water is rain, water and wind a thunderstorm, water and fire fog, and fire or wind without water a clear sky. Earth empties it.
- **Rain** waters every garden plot, fills every ditch, soaks the mage and the monsters every two seconds, puts burning things and grass fires out, slows fire through the grass (`fireRuns`) and takes 40% off fire's damage (`fireShare`).
- **Fog** halves how far monsters notice and how far the mage aims (`sightShare`), slows raiders on their way in (`marchShare`), waters the redcaps, and makes a spell hit half as hard again on a monster that has not seen him.
- **A thunderstorm** rains, blows (`windNow`, which carries grass fires), and drops lightning. A spot is marked for 1.4 seconds, then the bolt strikes monsters and mage alike within 38 pixels and lights tall grass; more than half are drawn to a monster near him, and they come faster during a raid. The evening tide stands higher (`surgeOf` in `areas/sea.ts`), and by morning it has left finds on the beach.
- **Under a roof** (the tower's two floors and the mine) the sky is always clear (`skyHere`).

```mermaid
flowchart TD
  cast["effect-landed on the stormglass"] --> charge["charge<br/>glass-charged, glass-emptied"] --> glass[("world.weather.glass")]
  day["a new day"] --> turn["turn<br/>today = forecast, the glass empty,<br/>the next coming sky drawn"]
  glass --> turn
  turn --> today[("world.weather.today")]
  today --> water["water, pour, dampen<br/>plots, soaked monsters and mage, fires out"]
  today --> thunder["thunder<br/>bolt-marked, then bolt-struck"]
  today -. "read through sky.ts" .-> rules["monsters (sight, march), the mage's aim,<br/>effects (fire, ambush), land.ts (wind, ditches, spread),<br/>the tide"]
  today --> look["WeatherView (scenes/weatherFx.ts),<br/>HdView.air, ambienceFor"]
```

**Looks.** `WeatherView` eases how much rain, fog and wind is in the air (`air`) and draws the banks of fog, the marks and bolts, and the stormglass's little sky. `HdView` takes the same `air` for the look of the open air (`outdoors`): it greys the light, softens the shadows, thickens the haze and lights up with a bolt, and hands the rain and the wind to the stage, which draws the streaks, the splashes, the wet ground and the grass leaning over (see [Ground, grass, water and air](hd-stage.md#ground-grass-water-and-air)). The HUD has no sign of the weather (Wes, 2026-12-22): today's is seen out of doors, and tomorrow's only over the stormglass, once a spell is in it. The top floor's three tall windows look out on the hills under today's sky, with rain running down the panes on a wet day (`drawTopWindows` in `towerView.ts`), and less daylight falls in through them the worse it is (`daylight`).

**Sound.** `rain`, `storm` and `fog` are ambiences, with `hearth-rain` in the tower's room on a wet day; the top floor, which has no fire, hears them as they are outside; each event has its own sound (see [Sound](sound.md)).

To try it: the snapshots `stormglass`, `weather-rain`, `raid-storm` and `raid-fog` (see [Playtest menus](playtest-tools.md)), the script commands `weather <sky>` and `forecast <sky>`, and the Cheats "Weather" and "Build the whole tower".

Placeholders, all Claude's picks: every number in `WEATHER`, how often each sky comes, what each mix makes, the stormglass's cost and look, and the sounds. Rain and storms did not make raids clearly harder for the test player.
