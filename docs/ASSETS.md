# Assets

What art and audio is in the repo, where it came from, and what is still a placeholder. The art style is Inkwell Cartoon (bold black outlines, flat colour); the UI is the wood and parchment kit. Characters, tiles and eight of the effects were made in PixelLab; nine more effect sheets are placeholders recoloured from those; props are PixelLab images with the Inkwell palette; the UI kit was drawn by code. Music and sound effects were generated with ElevenLabs.

| Folder | What | Status |
| --- | --- | --- |
| `assets/characters/mage/` | The mage: `idle.png` (8 directions, 48px), and four clips of 8 rows of 6 frames in 64px cells: `walk.png`, `cast.png` (the throw, for spells that fly), `channel.png` (staff raised, for sprays and auras; plays once and holds) and `cast-walk.png` (the slow shuffle during a cast); `dodge.png` (the dodge step, 8 rows of 4 frames, 64px cells); `knockout.png` (falling when his HP runs out, 8 rows of 7 frames, 64px cells); `mage.json` (layout) | Final look. Each action has its own clip. The throw has a small flame baked into the hand, which suits the two spells that use it (Fireball and the magma shot, both fire). The west row of the channel is the east row mirrored, and its north row comes from a second PixelLab run. No idle animation yet. |
| `assets/villagers/` | The starting five, facing south only: Maren, Tobin, Isolde, Wick, Old Fen | One frame each. No other directions or animations yet. |
| `assets/monsters/` | Bramble Imp, Capling, Lantern Shade, facing south only: a still frame each (`<id>.png`, 48px) and a folder each with one strip per action (`idle`, `walk`, `windup`, `attack`, `hurt`, `death`, 56px cells, 4 to 8 frames) and `<id>.json` (layout) | The three monsters are confirmed. The clips are first takes from PixelLab, picked by Claude. On the Imp's walk, wind-up and attack the generator lost its eyes, so they were painted back from its still frame. No other directions yet. |
| `assets/tiles/` | Four 16-tile terrain atlases (32px): dirt, cobble, water, forest floor, each blended with grass | Built by `scripts/tiles.py` from the previews in `art-src/tiles/`. Four tiles per atlas are derived, see below. |
| `assets/props/` | Tower, hut, tree, well, request board; and for the forest a pine, bush, rock, stump and signpost | In use. The five forest props are PixelLab images made with the palette of the existing art, Claude's pick and not reviewed yet. |
| `assets/plants/` | Gathering spots, 32px: `herb.png` and `shroom.png` (ready to pick), `herb-picked.png` and `shroom-picked.png` (growing back) | In use. PixelLab images with the same palette. Placeholders: what grows in the forest is not decided. |
| `assets/ui/kit/`, `assets/ui/kit.json` | The 49-sprite wood and parchment UI kit, with sizes, 9-slice margins, colours and fonts | The style is decided. The rune names and icons (Ember, Tide, Root, Gale) are placeholders. There is no art for a locked rune: the HUD shows the empty rune stone. |
| `assets/ui/fonts/` | Jersey 10 and Silkscreen | SIL Open Font License. |
| `assets/fx/` | Eight spell effect sheets with no character drawn in, and `effects.json` (frame size, count, columns, fps, loop, anchor point, layer): rune cast circle (ground and motes), staff glow, fireball shot and impact, water sprinkle, heal ring and plus | Drawn in the game by Fireball, Sprinkle, Heal and the cast circle every spell shares. The staff glow is not used yet (its staff-tip position is only known for the south-facing mage), and the heal's green body outline is meant to be drawn by the engine and is not yet. |
| `assets/fx/` (placeholders) | Nine more sheets with entries in `effects.json`: `sprout-spray`, `gust-spray`, `flame-spray` (from the water sprinkle), `mist-ring`, `gale-ring`, `dust-ring` (from the heal ring), `magma-shot`, `magma-impact` and `fizzle-puff` (from the fireball) | **Placeholders.** Made by `scripts/fx_recolor.py` (`npm run fx`), which copies an existing sheet and swaps its colours for another ramp of the Inkwell palette. They stand in for the seven spells and the fizzle that have no effect art of their own. The four empowered spells (the same rune twice) have no art of their own either and play their plain version's sheet; replace each with real art and delete its line in the script. |
| `assets/fx/hit-*.png`, `death-puff.png`, `warn-ring-*.png`, `spore-*.png`, `notice-mark.png` | Thirteen hit-feel sheets, also listed in `effects.json`: an impact spark per element (force, fire, water, earth, wind), a tick for light hits, the ground ring under a big hit, the puff where a monster dies, two sizes of warning ring, the Capling's glob and its shadow, and the "!" over a monster that noticed someone | Placeholders. Drawn by `scripts/hitfx.py` (`npm run hitfx`) in the Inkwell palette with a 1px black outline, following Spell VS Steel's rule that frame 0 of an impact is the hit frame. To be replaced by sheets made in PixelLab's effects workbench. |
| `assets/audio/sfx/`, `assets/audio/sounds.json` | 23 sound effects (mono MP3, 0.1 to 1.4 seconds) and the table that names them: file, volume and an optional playback rate | First picks, chosen by Claude without being listened to by a person. See [Sound and music](#sound-and-music). |
| `assets/audio/music/`, `assets/audio/music.json` | Four looping tracks (stereo MP3, 52 to 60 seconds) and their table: file, volume and loop points | First picks, as above. Only the town day track plays today. |
| `docs/town-mock.png` | The art thread's town mock-up that the map layout is modelled on | Reference only. |

## How a build ships them

```mermaid
flowchart LR
  files["assets/**/*.png, *.ttf, *.mp3"] --> glob["src/assetUrls.ts<br/>(Vite import.meta.glob ?url)"]
  meta["assets/**/*.json"] --> data["bundled as data<br/>(mage.json, effects.json, kit.json,<br/>sounds.json, music.json)"]
  glob --> reg["engine/assets.ts registry"]
  data --> reg
  reg -->|"npm run build / build:prod"| one["one index.html,<br/>assets packed in as data URLs"]
```

A build must be a single self-contained page so it can be published as a claude.ai artifact, so `vite-plugin-singlefile` packs every asset into it at build time. Only the build output holds them that way.

## Loading

- `main.ts` waits for `loadImages()` and the Jersey 10 font before the first screen, so every PNG is decoded and drawing code reads them synchronously: `assetImage('props/well.png')`.
- JSON is read with `assetData('ui/kit.json')`. `assets/fx/effects.json` is also imported directly by `src/game/fx.ts`, because the rules need its frame counts in Node.
- In Node (tests) nothing is registered: lookups come back empty and nothing draws, so the rules never depend on art.

## Adding an asset

Drop the file in the right folder; `src/assetUrls.ts` picks up every `.png`, `.ttf` and `.json` under `assets/` on the next build. Paths are relative to `assets/`. A new effect sheet also needs an entry in `assets/fx/effects.json` (`tests/spells.ts` checks that every entry's layout adds up, and `tests/data.ts` that every sheet a spell names exists). Source art that gets processed goes in `art-src/` with a script in `scripts/`. Art drawn by a script (`scripts/hitfx.py`) is written straight into `assets/` and committed. (`scripts/fx_recolor.py` is the exception: its sources are the shipped sheets in `assets/fx/` themselves.) Then add or update its row in the table above, with where it came from and whether it is a placeholder.

## Derived terrain tiles

PixelLab's full 16-tile sheets could not be downloaded when this was set up, only a 4 by 4 sample map of each tileset. That sample holds 12 of the 16 corner combinations. `scripts/tiles.py` makes the other four: two inner corners are mirror images of the two that exist, and the two diagonal tiles are stitched from quarters. The mirrored ones are used by the town map and look fine; the diagonals look rough, so the maps avoid them (`tests/area.ts` checks). Swap in the real sheets when they can be downloaded.

## Sound and music

The design asks for cozy 16-bit fantasy music and punchy 16-bit RPG effects. Everything here was generated with ElevenLabs (sound effects with `eleven_text_to_sound_v3`, music with `eleven_music_v2_5`) on 2026-12-13, one take each, and is Claude's first pick: nobody has listened to them yet, so treat every one as a placeholder to refine. PixelLab's music and sound tools were the first choice but need a tier 2 subscription the account does not have.

What was checked without ears: every file's length and level were measured, silent takes were regenerated (`interact` twice, `ui-open` and `coin` once), a transcription of each track found no sung or spoken words, and each track's loop was checked to sound the same after its end as after its start.

`scripts/audio.py` (`npm run audio -- <folder>`) builds `assets/audio/` from the downloaded files. The downloads are not in the repo; they are in the project's shared folder under `sound/src/` (`sfx/` and `music/`), and each can be fetched again from ElevenLabs by its generation id. For an effect the script cuts the silence from both ends, raises the level to just under full scale and writes a mono 96 kbps MP3. For a track it finds a loop and writes a stereo 112 kbps MP3 with a second of lead-in and lead-out around the loop.

| Track | Plays | Prompt, in short | Loop |
| --- | --- | --- | --- |
| `town-day` | In town by day (always, until the clock runs) | Cozy town theme: flute over harp arpeggios and pizzicato strings, bouncy bass, brushed percussion, 96 BPM | 50.0 s, between two moments where the track repeats itself |
| `town-night` | In town from 8 PM to 6 AM. Not heard yet | Night lullaby: music box and celesta over a slow string pad and harp, 70 BPM, no drums | 58.3 s. The track never repeats, so nearly all of it loops with a 2.5 second cross-fade |
| `forest` | In the forest (the area with the id `forest`) | Forest exploration: marimba and glockenspiel ostinato, clarinet melody, string pads, hand percussion, 104 BPM | 57.1 s, cross-faded as above |
| `defense-night` | Nothing plays it yet (for the defense night) | Battle theme: staccato strings and timpani, brass lead, marching snare, 150 BPM | 51.2 s, between two moments where the track repeats itself |

| Sound | Plays | Prompt, in short |
| --- | --- | --- |
| `cast-charge` | A cast begins | A soft rising shimmering hum |
| `spell-fire` | A fire spell goes off | A short punchy whoosh of flame |
| `spell-water` | A water spell goes off | A bright splash and sprinkle of droplets |
| `spell-earth` | An earth spell goes off | A low rumble and a chunky thud of rock |
| `spell-wind` | A wind or force spell goes off | A quick airy gust |
| `spell-heal` | A healing spell goes off | A gentle rising chime of bells |
| `impact-fire` | A fire shot bursts | A small crunchy burst of flame |
| `hit` | An actor is hurt, or another shot bursts | A single punchy thwack |
| `monster-die` | A monster dies | A quick descending poof |
| `mage-hurt` | The mage is hurt (nothing hurts him yet) | A short low buzzing blip |
| `footstep` | Every 18 steps of walking | A single soft footstep on grass |
| `interact` | The interact key reaches something | One bright bubbly pop |
| `area-change` | Walking into another area | A soft whoosh with a door creak |
| `rune-select` | A rune is pressed | One glassy crystal ping |
| `coin`, `pickup` | A reward with gold, with items | A two-note chime; a rising three-note blip |
| `ui-open`, `ui-close` | A menu opens, or closes by cancel. One file: close plays it slower | A two-note descending synth blip |
| `ui-move`, `ui-confirm` | The menu cursor moves; a menu closes by confirm | A tiny tick; a two-note rising chirp |
| `fizzle` | A cast fizzles | A sad descending sputter |
| `request-done`, `day-start`, `talk` | Nothing yet: for a finished request, a new morning and villager talk blips | A short fanfare; four soft bell notes; one short voice blip |

Known rough edges: `footstep` is 0.47 seconds long, which is long for a step; `mage-hurt`, `rune-select` and `area-change` came out very quiet and were raised a lot, so they may be noisy. Volumes in the two tables are guesses.

### ElevenLabs ids

All in the flow `kIqzHoYzVJDHQNH1greC` ("Game sound set"). Generation ids:

- Music: town-day `z8ynjbmEthDNSp3WqnaY`, town-night `v4N8E3l0XPF3A40JhrZg`, forest `8lqEi7mkdwbKmm2pc5jN`, defense-night `ih6Zt9Q7RCxJ6zGoNBHz`.
- Spells: cast-charge `72wRYSabj5JgwGAADuuY`, spell-fire `aLzEeydXnY4riXypifTe`, spell-water `kmcMMh7H18w8eiXBIqoz`, spell-earth `Kt36ZDLr6nyXYkQzyGkF`, spell-wind `ZnIZAdhpTcMY0MIos0hw`, spell-heal `gsQ8yjY7ibDQxmgzWhId`, impact-fire `CNkzIxJNUB28FlGLzsHR`, fizzle `GJmrdGlRrN4UhYpiTIEM`.
- Actors and the world: hit `FCS1gvcWKzsRrA2e9hPC`, monster-die `9qHUqR6cXq9pbdw3xgz4`, mage-hurt `Oa9x95mClj6M67TUT9GF`, footstep `HAHnHWuyTFk48vSbORU8`, interact `TIAF5sSvbUs9ulTS5qDw`, area-change `3Q3ygJYS6fp9QjgT0oQw`, rune-select `szTJxcW5O2aWvcGcOL4L`, talk `8wlPQZV1JRWu4RL9ILnp`, day-start `kAF2AQL6QBozBxgfF2BH`.
- Rewards and menus: coin `5z9x6F1G8YrthJ1mZHr5`, pickup `IMhAUU9lOBQDv3GM8HWt`, request-done `lnWBUBENPFpgywnU7xSR`, ui-open `igufjJrL7WZ9AbjgUUvh`, ui-move `6ncH7igTNSPQomiZzeEq`, ui-confirm `Y1Z9XFL01ckn0coE3r4P`.

## PixelLab ids

- Mage (final look, 8 directions): character `c48ffc83-a9c7-4810-b610-631bc2b2dbfa`. Walk animation group `0ce90d18-27ae-4c11-9f91-73c09eb749ff`, cast (the throw) `b5a5d6a3-a60d-4e26-834a-0d9a49c96448`, channel `b856404b-6e9c-4a59-8e84-daeda98731ed` (north row from `2747771f-21b4-4a2a-821d-abbfb17b15ed`), cast-walk `408e43b1-3740-43f8-a4b5-61f0ddc905dd`, dodge step (custom v3 animation, 4 frames) `591b634e-c716-4e24-b52e-37c231d8eddb`, knockout (template `falling-back-death`) `c3f9f344-ae80-4ad3-95e8-fcffc20aedce`.
- Style anchor for new characters: `ebcc969e-b18a-47dd-9d53-44b9c17c3d48`.
- Villagers: Maren `b409a1a7-3382-4249-9e13-8bbd3d3d9d71`, Tobin `d4c82b14-011f-4906-8485-25342f382d5f`, Isolde `d5332704-d5b6-412d-87f6-30208216fced`, Wick `d2c76e2f-f8c7-4e9f-be1e-40865d82916a`, Old Fen `e0fadc78-3a7f-4bcf-9a3e-6fe42ffe3d88`.
- Monsters: Bramble Imp `d50b2077-064a-4837-b50d-f7988bddc54f`, Capling `62714706-3f46-44b9-a72c-3331540627da`, Lantern Shade `5d6a157d-3350-472d-b2e8-448bd24997c7`. Their clips are custom v3 animations, south only, named on each character: Imp `idle`, `scurry` (walk), `coil` (wind-up), `attack`, `flinch` (hurt), `death`; Capling and Shade `idle`, `walk`, `windup`, `attack`, `hurt`, `death`. Each strip drops the still frame PixelLab puts first.
- Tilesets (32px, chained on grass tile `cf85d77f-063d-45bd-9ca5-806e0bab831a`): grass and dirt `0a52b5ed-30dd-4832-bdaf-1896da66fc59`, grass and cobble `782640ef-8b64-425c-bd8a-9bfcb8339cce`, water and grass `c21a129b-e334-4439-bf74-646428661a47`, grass and forest floor `51c18e56-4c2f-4e39-bbb3-d9a57630c265`.
- Forest props and plants (pixflux images, job ids): pine `1e1735ac-6d34-47ae-baa0-b86f2250adc3`, bush `4e495093-283a-4819-bc99-bfd1510fd22b`, rock `1d51444f-0d29-46e7-a6c1-c67cb697d7d5`, stump `eb1e162d-e5e4-4af1-90c7-8d408c61f46a`, signpost `812da67f-935d-40b5-a5a9-1544ba2b75b9`, herb `1641bd7d-06bf-44d9-8ad9-aa1e2d1efece`, picked herb `b9a290dc-21f1-4212-89d6-d1d5e1792845`, redcaps `d1a5c856-4806-41b9-9290-02885af58f1e`, picked redcaps `c64b171d-ab0c-4d49-a793-675ec0818520`.
