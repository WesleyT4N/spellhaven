# Settings and the options menu

`src/scenes/settings.ts` holds what belongs to the player and not to a game: the keys of every action and three volumes. It is kept in the browser's storage under its own name (`spellhaven.settings`), apart from the save, and is not part of the World. A new game or a loaded save changes none of it.

```mermaid
flowchart LR
  store["engine/storage.ts<br/>'spellhaven.settings'"] <--> settings["scenes/settings.ts<br/>keys per action, volumes"]
  options["overlays/options.ts<br/>the options menu"] -- "rebind(), resetKeys(), setVolume()" --> settings
  settings -- "keysFor(action)" --> controls["controls.ts<br/>readControls()"]
  settings -- "hintFor(action), walkHint()" --> hud["hud.ts and the menus<br/>key hints"]
  settings -- "applyVolumes()" --> audio["engine/audio.ts<br/>setVolumes()"]
  pause["Pause menu: Options"] --> options
  title["Title screen: Options"] --> options
```

- `ACTIONS` is the list of everything with a key, with its default keys and the name the menu shows. An action may have several keys by default (W and the up arrow, K and Space, both Shifts); the first is the one the hints show. A new action with a key is one more row there, and the options menu lays it out by itself.
- `rebind(action, key)` gives an action one key in place of all it had. If another action held that key it loses it, and if that leaves it with none it takes the first action's old key, so the two swap. Esc, the dev overlay key and F2 are fixed and are refused. No key is ever on two actions (`tests/settings.ts`).
- `parseSettings()` reads stored text. Anything missing or broken falls back to its default, so settings written by an older build still load after an action is added.
- The HUD's key hints (spell bar, quick slots, menu buttons, the play keys bottom left) and the hints the menus show (which key closes the bag, the grimoire or the quest log, takes a note, follows a quest, switches tabs, moves through a list) are read from the settings every frame, so they always show the player's own keys. Only the fixed keys (Esc, Enter) are written out.
- The options menu (`overlays/options.ts`) opens from the pause menu and from the title screen. Its three sliders move in tenths with left and right, or go where they are tapped. Confirm on a key row makes the menu wait for the next key press, which becomes that action's key; Esc or a tap leaves it as it was. While it waits, `capturing()` is true and the play scene does not treat the press as the mute key. `UiInput.keys` carries the step's raw key presses for this. "Default keys" puts every key back and leaves the volumes.
- With touch controls on screen the key rows are left out: the menu shows the volumes only.
- `optionsLayout()` says where each row sits and `optionsMove()` which row a direction key reaches, so the test checks that the menu fits every screen shape and that every row can be reached.

Placeholders: the default keys other than the ones Wes chose (runes on U, I, O and P, cast on K, use on J), the menu's layout and wording, and volume steps of a tenth. The mute choice is not kept. Touch has no options for its buttons.
