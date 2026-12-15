# Spellhaven

A cozy wizard life sim: you are the town's mage, helping the residents with rune spells.

![The town square with the mage, a villager and the well](docs/media/town.png)

This is the foundation the rest of the game is built on: a town you can walk around as the mage, with four runes that combine into fourteen spells, each landing real effects, villagers with requests to take from the board or in talk, monsters that fight back, music and sound effects, days that pass, a game that saves, and a defense night at the end of the week. Design doc: https://claude.ai/artifact/PN9r1RSgLGPNMJTUWhc9RX

## Run it

```sh
npm install
npm run dev        # then open the address it prints
```

The game opens on a title screen: Enter starts a new game, or continues the saved one. Walk with WASD or the arrow keys. The hotbar at the bottom holds what the mage can take in hand: 1 to 6 take a slot, Q and E or the mouse wheel step along it (or click a slot), and K (or Space) uses what is held. He starts with his staff in hand, which is what runes and spells need. Press one or two runes with U, I, O and P under the right hand (fire, water, earth, and wind once it is unlocked), in any order (the same rune twice makes a stronger version of its spell), and cast what they make with K (Space works too); the spell goes the way the mage faces (a shot such as the fireball leans toward a monster close to that line), and he can only shuffle until it has gone off. K again repeats it, and H clears the runes pressed so far. Shift is a quick dodge step the way you are heading, and it interrupts a cast. L locks your aim onto the nearest monster (the one you face first): the mage keeps facing it while you walk, a gold ring marks it, and spells fly straight at it. L again lets go. G opens the grimoire, which lists the spells found so far. J interacts with what is in front of the mage: it talks to a villager (J again closes the talk box) and picks herbs and redcaps in the forest, which is east along the town's road. On the grass around the tower, an earth spell turns the ground it lands on into garden plots. J at an empty plot sows seeds bought at the store, a water spell waters the plots it covers, and a crop grows a day each morning after a day it was watered. Herbs are ready after two such days and redcaps after three, and J picks them. Using the board in the square opens the request board, and R lists the requests you have taken. The stall on the square is the general store (E): it buys what you gather and sells food and brewing ingredients. Walk up to the tower's door to go inside, where E at the alchemy bench mends it and then brews potions, which take a few game hours. B opens the bag, where food and potions can be eaten or drunk, and which shows the hotbar and the two quick slots under the pack: drag an item onto a slot with the mouse (or press the slot's own key, 1 to 6, Z or X), along the hotbar to move it, or off it to take food, a potion or seeds off. Z and X use the two quick slots. Mana comes back slowly by itself while the mage is not casting, and food and potions bring it back faster. Esc pauses and M mutes. Options, on the pause menu and the title screen, sets the volumes and lets you choose the key for every action; the keys named here are the defaults. E at the bed in the tower asks whether to sleep, which ends the day. A day lasts about 20 minutes, and a mage still up at 1 AM passes out. From day 5 the bag has a Craft tab (C opens it), where an ember trap, a frost ward or a root barrier is made from materials in the bag. It is an item like any other and goes on the hotbar: take it in hand and K sets it down in front of the mage, snapped to the tile grid, anywhere in the town it fits (each takes a block of 2 by 2 tiles, shown as a square on the ground). J beside one picks it back up. Food and potions dragged onto the hotbar in the bag can be eaten from there too. On day 7 the inn's bell rings at 6 PM, the villagers go inside, and at 9 PM monsters come in waves by the east and south roads; the night is lost if they break down the inn's door, and there is no sleeping until it is over. The pause menu can save and quit; the game also saves each morning and when the page is hidden or closed. Music and sound start at your first key press or touch, as browsers require. On a touch screen, drag on the left half to walk. The round rune buttons, the red action button, the blue Dodge button (Cast, or Place or Eat for what is in hand) and the aim lock button (a crosshair) are bottom right. The action button turns green and becomes the use button (Talk, Pick, Shop and so on) whenever there is something in reach to use. A small button with a cross clears the runes pressed, and is there only while some are. Tap a slot of the hotbar to take that item in hand, and in the bag drag items onto the hotbar or a quick slot with a finger. The requests, book, bag and pause buttons are top right. Quick items and muting by touch are not in yet. In the dev build the ` key shows what blocks walking, every hitbox, where spells and monster hits will land, where the game is and the last few events. F2 opens the asset lab: every sprite, animation, spell effect and sound, with their timing and anchor numbers to tweak and, under `npm run dev`, save back to `assets/`. Its Test ground tab is a playable corner of the town with target dummies for trying every rune combination, at full speed or slowed down. So that trying a change does not mean starting a new game, the dev build has two menus more: Jump to, on the title screen, starts from the end of the arrival, any morning of the first week or the evening before the defense night (the dev build plays the week with the bot to make them, so they always match the current rules), and Cheats, a fourth button on the pause menu, gives gold, items and unlocks, fills the bars, calms the monsters, moves the clock on, sleeps until morning, goes to any area and runs the game at up to 8x. Both work by key and by tap, and neither is in the player build.

| Command | What it does |
| --- | --- |
| `npm run dev` | The game with live reload, and an asset lab (F2) that can save tweaks to `assets/` |
| `npm run build` | Type-check, then build `dist/index.html`: the whole game in one file, dev tools on (it plays the first week with the bot to make the Jump to menu's starting points) |
| `npm run build:prod` | The same into `dist-prod/`, dev tools off |
| `npm run build:native` | Type-check, then build `dist-native/`: the player build for the Windows and Android apps, with its asset files beside the page |
| `npm run desktop` | Build it and open the game in the Windows app's window (Electron) on this machine |
| `npm run dist:win` | Build it and package the Windows portable `.exe` into `release/` (works on Linux, unsigned) |
| `npm run android:sync` | Build it and copy it into the Android project; then `cd android && ./gradlew assembleDebug` builds the APK (needs the Android SDK) |
| `npm run build:editor` | Type-check, then build `dist-editor/index.html`: the script editor page with its pictures of the game, in one file to publish |
| `npm run typecheck` | Type-check the game, the tests and the scripts |
| `npm test` | The rules in Node: areas, mage, spells, runes, monsters and hit feel, the world, the day loop and saves, the forest and gathering, villagers, requests, the store and the alchemy bench, the garden, the defense night, the story, the script, the player's settings and the options menu, the content tables, the sound choices, the menu highlight's motion, the asset lab's catalogue, the ink outline, property tests, the whole first week played by a bot, and the dev build's Jump to points and cheats |
| `npm run test:e2e` | The dev build, its asset lab and the script editor page in a headless browser (run `npm run build` and `npm run build:editor` first) |
| `npm run sim -- "walk e 60; rune 1; cast; wait 60"` | Play the rules from a terminal and print what happened (`--map`, `--json`, `--seed n`) |
| `npm run drive -- "rune 1; cast; wait 40; shot cast"` | Drive the dev build in a headless browser and save screenshots to `shots/` (run `npm run build` first) |
| `npm run perf` | Measure frame time, canvas calls, allocations and load time of the build in a headless browser, on a desktop and a phone profile (`--only <scene>`, `--profile`, `--json <file>`; run `npm run build` first). For comparing builds on one machine |
| `npm run week` | A bot plays the first week from New game through the defense night and prints what each day earned, the requests done and how the night went (`--seed n`, `--hands n` for another player, `--lazy` for one who does not prepare, `--log` for every note it made) |
| `npm run tiles` | Rebuild the ground art in `assets/tiles/` and `assets/decals/` from `art-src/` (needs Python with Pillow) |
| `npm run title` | Rebuild the title screen logo, sparkles and smoke in `assets/ui/title/` (needs Python with Pillow) |
| `npm run requestart` | Rebuild the request props' looks, five item icons and the requests menu button from `art-src/requests/` (needs Python with Pillow) |
| `npm run hitfx` | Redraw the hit effect sheets in `assets/fx/` (needs Python with Pillow) |
| `npm run babble`, `npm run whoosh` | Rebuild the villagers' babble syllables in `assets/audio/sfx/voice/`, and the dodge whoosh (need Python with numpy, and ffmpeg) |
| `npm run touchart` | Redraw the touch screen's use and clear buttons and the clear key hint (needs Python with Pillow) |
| `npm run lockart` | Redraw the aim lock's ring, touch buttons and key hint (needs Python with Pillow) |
| `npm run signs` | Redraw the building signs in `assets/props/` (needs Python with Pillow) |
| `npm run tower` | Rebuild the round tower room's picture, the mage's eating clip and the alchemy effect sheets (needs Python with Pillow) |
| `npm run icons` | Redraw the store's item icons in the UI kit (needs Python with Pillow) |
| `npm run carry` | Rebuild the mage's carry sprites from `art-src/mage/` (needs Python with Pillow) |
| `npm run menubuttons` | Rebuild the small menu buttons of the keyboard HUD from the touch buttons (needs Python with Pillow) |
| `npm run storyart` | Redraw the story's marker and edge arrow (needs Python with Pillow) |
| `npm run defenseart` | Rebuild the defenses' sprites, effect sheets and icons from `art-src/defenses/` (needs Python with Pillow) |
| `npm run gardenart` | Redraw the garden's soil, the sown-seed mound and the two seed icons, and copy the young redcaps from `art-src/garden/` (needs Python with Pillow) |
| `npm run appicon` | Remake the Windows app's icon and the Android launcher icons and splash from the title logo (needs Python with Pillow) |
| `npm run audio -- <folder>` | Rebuild `assets/audio/` from a folder of generated source audio (needs Python with numpy, and ffmpeg) |
| `npm run script:check`, `npm run script:list` | Check `script/script.json`, the game's words, for problems; list every entry with who says it, when and how much room it has |
| `npm run script:status -- <listing>`, `script:pull -- <listing>`, `script:push -- [listing]` | Carry the script between `script/script.json` and the script editor page: see what was edited on the page, take it into the file, and write what brings the page up to date into `.scriptsync/` |
| `npm run editor:shots` | Take the town and tower pictures the script editor's previews stand on, `script/editor/backdrop-*.png`, from the dev build (run `npm run build` first) |

## Releases

Run Actions > Release > Run workflow with a version such as `0.2.0`, or push a tag (`git tag v0.2.0 && git push origin v0.2.0`). The workflow makes a GitHub Release of that version with three files: the Windows portable `.exe`, the Android APK and the one-file web page of the player build, and notes listing the pull requests merged since the last release. Nothing is signed for a store: on Windows, SmartScreen needs "More info > Run anyway", and Android asks to allow installs from the browser or file manager. The APK is signed with the play-test key kept in the repository's secrets, so a newer APK installs over an older one and keeps its saves. The `.exe` has not yet been run on Windows, nor the APK on a phone. Details in [Releases and the apps](docs/ARCHITECTURE.md#releases-and-the-apps).

## Stack

The same as [Spell VS Steel](https://github.com/WesleyT4N/spell-vs-steel): TypeScript and plain Canvas 2D with no engine, built by Vite into one self-contained HTML file for the browser, wrapped by Electron for Windows and by Capacitor for Android.

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the systems fit together and where the code lives, with diagrams. Kept current: a change to the structure updates it in the same PR.
- [docs/SCRIPT.md](docs/SCRIPT.md): the game's words, for whoever writes them: where each line shows, how much room it has, how the script editor page shows a line in the game, and how an edit there reaches the game.
- [docs/ASSETS.md](docs/ASSETS.md): what art and audio is in the repo, where it came from and what is still a placeholder.
