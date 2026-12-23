# Settings and the options menu

`src/scenes/settings.ts` holds what belongs to the player and not to a game: the keys of every action, three volumes and how finely the world is drawn (the resolution). It is kept in the browser's storage under its own name (`spellhaven.settings`), apart from the save, and is not part of the World. A new game or a loaded save changes none of it.

```mermaid
flowchart LR
  store["engine/storage.ts<br/>'spellhaven.settings'"] <--> settings["scenes/settings.ts<br/>keys per action, volumes, resolution"]
  options["overlays/options.ts<br/>the options menu"] -- "rebind(), resetKeys(), setVolume(),<br/>setResolution()" --> settings
  settings -- "keysFor(action)" --> controls["controls.ts<br/>readControls()"]
  settings -- "hintFor(action)" --> hud["hud.ts and the menus<br/>key hints"]
  settings -- "applyVolumes()" --> audio["engine/audio.ts<br/>setVolumes()"]
  settings -- "resolution" --> stage["main.ts, placeStage()<br/>the size of the 3D stage's canvas"]
  pause["Pause menu: Options"] --> options
  title["Title screen: Options"] --> options
```

- `ACTIONS` is the list of everything with a key, with its default keys and the name the menu shows. An action may have several keys by default (W and the up arrow, K and Space, both Shifts); the first is the one the hints show. A new action with a key is one more row there, and the options menu lays it out by itself.
- `rebind(action, key)` gives an action one key in place of all it had. If another action held that key it loses it, and if that leaves it with none it takes the first action's old key, so the two swap. Esc, the dev overlay key and F2 are fixed and are refused. No key is ever on two actions (`tests/settings.ts`).
- `parseSettings()` reads stored text. Anything missing or broken falls back to its default, so settings written by an older build still load after an action is added.
- The HUD's key hints (the spell row, quick slots, menu buttons) and the hints the menus show (which key closes the bag, the grimoire or the quest log, takes a note, follows a quest, switches tabs, moves through a list) are read from the settings every frame, so they always show the player's own keys. Only the fixed keys (Esc, Enter) are written out.
- The options menu (`overlays/options.ts`) opens from the pause menu and from the title screen. Its volume sliders move in tenths with left and right, or go where they are tapped; the resolution's moves from one choice to the next, and a tap picks the choice nearest to it. Confirm on a key row makes the menu wait for the next key press, which becomes that action's key; Esc or a tap leaves it as it was. While it waits, `capturing()` is true and the play scene does not treat the press as the mute key. `UiInput.keys` carries the step's raw key presses for this. "Default keys" puts every key back and leaves the sliders.
- With touch controls on screen the key rows are left out: the menu shows the sliders only, a little further apart.
- `RESOLUTIONS` are the choices for the resolution: 100%, 75% and 50% of the screen's own pixels each way, so 75% leaves a little over half the pixels to draw and 50% a quarter. It is for a phone or computer whose graphics card is the slow part. Only the 3D stage gets coarser; the HUD, the menus and all text stay sharp. It is 100% until the player picks another, and the game never changes it by itself (Wes, 2026-12-22). It takes effect on the next frame, so the world behind the menu shows it at once.
- `optionsLayout()` says where each row sits and `optionsMove()` which row a direction key reaches, so the test checks that the menu fits every screen shape and that every row can be reached.

Placeholders: the default keys other than the ones Wes chose (runes on U, I, O and P, cast on K, use on J), the menu's layout and wording, volume steps of a tenth, and which resolutions there are to pick. The mute choice is not kept. Touch has no options for its buttons.
