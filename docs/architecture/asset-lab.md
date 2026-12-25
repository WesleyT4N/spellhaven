# Asset lab

`src/dev/lab/`, dev build only. One screen to look at every sprite, character animation, spell effect, model and sound the game ships, to tweak the numbers kept beside them, and to try spells in a playable test ground. Open it with F2 or by adding `#lab` to the address (`#lab/fx/lock-on` opens one entry, `#lab/play/fx:campfire` the test ground with a world effect, `#spell-lab` the test ground with its [spell reach sliders](#spell-reach)); F2 goes back to the game where it was left.

![The asset lab on the Effects tab](../media/lab.png)

The lab names no asset. `catalogue.ts` sorts what the asset registry holds into five lists (the sixth tab is the test ground, below), so anything dropped under `assets/` shows up on the next build:

| Tab | Lists | Found by |
| --- | --- | --- |
| Sprites | Every PNG, by folder. A folder heading shows the whole folder at once | The file extension |
| Animations | Each clip of each character sheet, in all its directions or one | A JSON file with a `cell` size and clips that name a `sheet` (the layout of `characters/mage/mage.json`) |
| Effects | Each entry of the effect table | JSON entries with `file`, `frameWidth`, `frameHeight` and `frames`, that `game/fx.ts` also knows |
| Models | Each model file, and each shape of one that has several (the trees) | `.glb` paths under `models/` in the registry |
| Sounds | Each entry of a sound table, and each audio file no table names | JSON entries whose `file` or `files` name audio, and `.mp3`, `.ogg`, `.wav` paths in the registry |

```mermaid
flowchart LR
  reg["engine/assets.ts<br/>assetPaths, assetDataPaths, assetData"] --> cat["catalogue.ts<br/>buildCatalogue: sprites, clips, effects, sounds"]
  cat --> scene["LabScene (lab.ts, stage.ts)<br/>draws on the game canvas"]
  cat --> panels["Side panels (DOM)<br/>lists, view controls (lab.ts),<br/>settings (settingsForm.ts)"]
  panels --> tweaks["Tweaks (tweaks.ts)<br/>each file, and a copy of it as it was"]
  tweaks -- "setAt: edits the object in place" --> json["the JSON objects the game reads<br/>effects.json, mage.json"]
  json --> scene
  json -. "same objects" .-> game["PlayScene, game/fx.ts"]
  tweaks -- "POST /__lab/save" --> save["scripts/labSave.ts<br/>npm run dev only"]
  save -- "formatLike: same layout, one-line diff" --> disk["assets/**/*.json"]
  panels -- "Copy JSON" --> clip["clipboard, on a built page"]
  hook["window.spellhavenLab<br/>npm run drive: lab, labstep, labview, labset"] --> scene
```

- `LabScene` is a `Scene` like the play scene, so it draws on the same canvas at whole-pixel zoom, through `drawTab` in `stage.ts`. Effects are drawn by the game's own `drawFrame` and `fxFrame`, so what the lab shows is what play shows. Character frames come from `clipFrame` in the catalogue, which repeats the arithmetic of `drawMage` in `characterView.ts` (at the art's own size: the lab leaves out the mage's `scale`); `tests/lab.ts` holds the two together.
- An effect can be played with the mage standing in (feet or staff tip on the anchor), flipped, turned, slowed, stepped a frame at a time, and with other effects playing along in step (the cast circle's two layers). Marks show the anchor, the feet point and the frame box.
- The settings panel is built from the entry's own fields: every number, switch and text gets an input. A field another stream adds (a scale, a volume) appears with no change here. A tweak is written into the object the game already holds, so it also shows in play until the page reloads. A tweak that makes an effect's layout run off its sheet is called out.
- Saving: under `npm run dev`, "Save to file" posts the whole JSON file to `/__lab/save` and `scripts/labSave.ts` rewrites it in the layout it already had, so the diff is the tweak. The endpoint writes only JSON files that already exist under `assets/`. A built page has no server, so there the button is off and "Copy JSON" gives the file's text.
- The view controls of every tab but Sounds have an Ink row: `outline` shows sprites and clips with their [ink outline](ink-outlines.md), as the game draws them, or as the plain files; `heavy` and the colour box change `assets/ink.json` and re-ink everything at once, and Save writes that file. `labview ink=false` does the first from a drive script, and `labset ink.json tint 0` reaches the rest.
- The Models tab draws the file as it is, with the canvas rather than the stage: the model turning, seen from the stage's own angle, each face wearing its piece of the sprite and darkened or lightened by its shade, or (Show: on its sprite) the sprite with every face's edges drawn over it where the stage puts them from the front, which is where each corner lands on its own pixel, and the foot point marked. Turn stops and starts it; `labview fitted=true` shows it on its sprite from a drive script.
- The Sounds tab lists the rows of `audio/sounds.json` and `audio/music.json` and plays a file with a plain `Audio` element at the `volume` and `rate` its row gives it, not through `engine/audio.ts`, so a track's loop points are not heard there.
- What is not editable: anything kept in code and not in a JSON asset (the one-frame villagers' and monsters' feet point in `characterView.ts`, the content tables in `src/game/data/`), and colours or scale, which no asset has a field for.
- `window.spellhavenLab` is the lab's hook: `open(tab, entry)`, `close()`, `isOpen()`, `list(tab)`, `step(n)`, `view({...})`, `set(file, path, value)`, `dirty()`, `save(file)`, `state()`, and for the test ground `cast(spell)`, `reach(spell, field, value)`, `world` and `log()`.

## The test ground

![The lab's test ground after casting Steam](../media/lab-ground.png)

The Test ground tab is the game itself, played with the game's keys, for trying rune combinations and watching the casting animations, effects and sounds together. It is a second `PlayScene` with its own World, so the game the lab was opened over is not touched. `TestGround` (`testGround.ts`) owns it and steps it; `playground.ts` sets that World up and tends it between steps, the way the dev script's edits do. The rules are unchanged. Its Hitboxes switch draws the dev hitbox view (`scenes/devBoxes.ts`, the same one the dev overlay draws in the game) over the test ground, with the legend of its colours in the panel: feet, hurt boxes, shots, spell areas, monster reaches and the aim lock. The State and events button toggles the dev overlay's text there. In the Animations tab, a monster's sheet is drawn with its feet box (yellow) and hurt box (orange) on the foot point when Marks is on.

```mermaid
flowchart LR
  new["newRange()<br/>town, every rune unlocked,<br/>both rune slots open,<br/>three dummies and a hurt villager"] --> scene["PlayScene<br/>its own World"]
  keys["readControls()<br/>every 60 Hz step"] -- "mergeControls: presses kept<br/>until the next game step" --> step["TestGround.step<br/>once per game step, slower in slow motion"]
  list["Spell list (every spell under each shape)<br/>spellPresses: shape, runes, then cast"] --> step
  step -- "PlayScene.step(controls)" --> scene
  step --> tend["tendRange<br/>mana topped up, targets come back"]
  scene -- "events" --> log["What happened<br/>the last forty events"]
  scene -- "drawn between the panels" --> canvas["game canvas"]
```

- The left panel lists every spell there is (`everySpell`: each combination of runes in each shape) under its shape's heading, with its runes; a click presses the shape, those runes and cast, one a step, exactly as the keys would. A new spell row or shape is listed with no change here. Under the switches, the right panel names the picked spell's parts: its runes, shape and effect tags, and the sounds its cast is heard as (`spellSounds`).
- The mage starts facing a dummy (monster rows from `data/monsters.ts`, standing still). A villager at half health stands by for heals. With the switches on, mana is topped up every step, a dummy that dies is back after 90 steps, and a healed villager is hurt again.
- Slow motion (down to a tenth), pause and single steps slow the whole game, sounds included. In slow motion the keys are still read 60 times a second and merged, so a quick tap is not lost between two game steps.
- While it steps and draws the test ground, the lab narrows the screen (`within` in `gfx.ts`, which sets `view.x` and `view.w` and puts them back) to the space between the panels, so the camera and HUD centre there and a click presses what is drawn under it. The lab's `worldPart()` gives `main.ts` the same space, and the HD stage's canvas is laid over that part of the screen alone (`placeStage`): the stage fills its canvas, so the two must be the same shape or the world is stretched.

### Spell reach

![The spell lab on a phone: Sprinkle's distance and area as sliders beside the game](../media/lab-reach.png)

For trying how far spells reach and how wide they land, by playing. It opens from Cheats (Spell lab), from `#spell-lab` in the address, or by picking a spell in the test ground's list, and it follows the last spell cast.

```mermaid
flowchart LR
  form["reachForm.ts<br/>a slider and - / + for each number"] --> sr["SpellReach (reach.ts)<br/>set: kept to the number's range and steps"]
  sr -- "in place" --> table["the Shape objects of<br/>data/spells.ts"]
  table --> rules["spells.ts: the next cast"]
  table --> fx["recipeFor: the effect,<br/>fitted to the new reach"]
  table --> area["drawSpellArea (devBoxes.ts)<br/>the outline on the ground"]
  sr -- "text()" --> copy["Copy changes<br/>Spray, one rune: Area 72 (was 56)"]
```

- A bolt has a range and a speed, a spray a distance and an area, a ring an area, a wall a distance and a length, all in map pixels (a tile is 32). Spells that share a reach change together, and the panel names them; "every Spray together" changes the whole shape, each spell by the same share.
- The outline shows where the picked spell would land from where the mage stands. It has a switch of its own.
- A change is felt in the test ground and in the game under the lab, until the page is loaded again. Nothing is saved: Copy changes gives the numbers that differ as text, to be written into `data/spells.ts`. Put back undoes them all.
- On a screen under 1000 pixels wide (a phone) the test ground has one panel with buttons for a thumb, on the right, or under the game when the phone is held upright. It picks the spell itself, by shape and runes, since the list is not shown; Hide folds it away and a Spells button brings it back. The other tabs are laid out for a computer.
