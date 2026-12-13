# Assets

What art and audio is in the repo, where it came from, and what is still a placeholder. The art style is Inkwell Cartoon (bold black outlines, flat colour); the UI is the wood and parchment kit. Characters, tiles and the effects were made in PixelLab; props are PixelLab images with the Inkwell palette; the UI kit was drawn by code. Music and sound effects were generated with ElevenLabs.

| Folder | What | Status |
| --- | --- | --- |
| `assets/characters/mage/` | The mage: `idle.png` (8 directions, 48px), and five clips of 8 rows of 6 frames in 64px cells: `walk.png`, `cast.png` (the throw, for spells that fly), `channel.png` (staff raised, for sprays and auras; plays once and holds), `cast-walk.png` (walking slowly forward during a cast) and `cast-strafe.png` (sidestepping or backing away during a cast, still facing the way the spell will go; its west row is the east row mirrored, and it is Claude's pick, not reviewed yet); `dodge.png` (the dodge step, 8 rows of 4 frames, 64px cells); `knockout.png` (falling when his HP runs out, 8 rows of 7 frames, 64px cells); `mage.json` (layout) | Final look. Each action has its own clip. The throw has a small flame baked into the hand, which suits the two spells that use it (Fireball and the magma shot, both fire). The west row of the channel is the east row mirrored, and its north row comes from a second PixelLab run. No idle animation yet. |
| `assets/villagers/<id>/`, `assets/villagers/villagers.json` | The starting five (Maren, Tobin, Isolde, Wick, Old Fen), each with `idle.png` (8 directions, 48px) and `walk.png` (8 rows of 6 frames, 64px cells). `villagers.json` is the layout they share | In use. The south-facing standing frame doubles as the portrait in the talk box until there is portrait art. No idle animation yet. |
| `assets/monsters/` | Bramble Imp, Capling, Lantern Shade, facing south only: a still frame each (`<id>.png`, 48px) and a folder each with one strip per action (`idle`, `walk`, `windup`, `attack`, `hurt`, `death`, 56px cells, 4 to 8 frames) and `<id>.json` (layout) | The three monsters are confirmed. The clips are first takes from PixelLab, picked by Claude. On the Imp's walk, wind-up and attack the generator lost its eyes, so they were painted back from its still frame. No other directions yet. |
| `assets/tiles/` | Four 16-tile terrain atlases (32px): dirt, cobble, water, forest floor, each blended with grass | Built by `scripts/tiles.py` from the previews in `art-src/tiles/`. Four tiles per atlas are derived, see below. |
| `assets/props/` (request props) | What the requests change, each with a sprite per state: `lantern` and `lantern-lit`, `plot-dry` and `plot-wet`, `hearth` and `hearth-cold`, `forge` and `forge-hot`, `cabbages`, `cabbages-beetles` and `cabbages-burnt`, `cat` and `cat-stuck`, and `fallen-tree` | In use. PixelLab images in `art-src/requests/`, made with the palette of the existing art; `scripts/requestart.py` (`npm run requestart`) derives the other states from each by recolouring and drawing over it. Claude's picks, not reviewed yet. |
| `assets/props/` | Tower, hut, tree, well, request board; and for the forest a pine, bush, rock, stump and signpost | In use. The five forest props are PixelLab images made with the palette of the existing art, Claude's pick and not reviewed yet. |
| `assets/plants/` | Gathering spots, 32px: `herb.png` and `shroom.png` (ready to pick), `herb-picked.png` and `shroom-picked.png` (growing back), and `deadwood.png` and `deadwood-picked.png` for firewood | In use. PixelLab images with the same palette. Placeholders: what grows in the forest is not decided. |
| `assets/ui/kit/`, `assets/ui/kit.json` | The 60-sprite wood and parchment UI kit, with sizes, 9-slice margins, colours and fonts. `touch_dodge` (a plain blue round button, like the other touch buttons) was added for the dodge step. The touch controls added `touch_use` (green), `touch_rune_on` (yellow: its rune is in the combination), `touch_rune_locked` (grey), the menu buttons `touch_pause`, `touch_bag` and `touch_book` (with a keyboard the HUD shows the same three bottom right, each over a keycap), and each rune with no box for the rune buttons (`rune_<name>_glyph2`). The requests added five item icons (`icon_firewood`, `icon_thorn`, `icon_turnip`, `icon_fish`, `icon_stew`) and a fourth menu button, `touch_requests`, drawn by `scripts/requestart.py` and not listed in `kit.json`. Four 11px glyphs with no button behind them, `key_walk`, `key_cast`, `key_dodge` and `key_use`, are the play-key hints of the keyboard HUD: cream with an ink outline, Claude's pick, and not listed in `kit.json`. `touch_saved` is in the kit and drawn by nothing. All drawn by the kit's generator, like the rest | The style is decided. The rune names and icons (Ember, Tide, Root, Gale) are placeholders. There is no art for a locked rune: the rune bar shows the empty rune stone and a touch rune button goes plain grey. The touch buttons' sizes, colours and the three menu icons are placeholders. |
| `assets/props/` (the store and the tower room) | `stall.png` (the general store's stall, 96px), `bench.png` and `bench-broken.png` (the alchemy bench mended and not, 64px), `bed.png`, `bookshelf.png`, `doormat.png`, and `tower-room.png` (the whole round room as one picture, 288 by 256: plank floor, curved brick wall, one window in the middle of the back wall) | In use, Claude's picks. PixelLab images made with the palette of the existing art, all drawn front on, facing south, so the furniture stands the same way; `bench-broken.png` is made from `bench.png` by `scripts/tower.py` (bottles gone, a split top, dust, a cobweb); the room is built by `scripts/tower.py` from a plank tile, a brick tile and a window in `art-src/tower/`, bent round a circle. The stall stands in for a store building. |
| `assets/tiles/planks.png`, `art-src/tower/` | The plank floor as a 16-cell atlas (every cell the same tile; it lies under the room's picture), and the sources `scripts/tower.py` reads: `planks.png`, `wall.png`, `window.png` and `consume-rows.png` (the eating clip as PixelLab returned it) | Built by `npm run tower`. |
| `assets/characters/mage/consume.png` | The mage eating or drinking: 8 rows of 6 frames in 64px cells. He lifts something to his mouth and lowers it | In use for food and potions alike (the same motion); crumbs or rising hearts or drops show which. Cut from PixelLab's 56px frames by `scripts/tower.py`. Claude's pick, not reviewed. |
| `assets/fx/brew-*.png`, `mend-burst.png`, `drink-*.png`, `eat-crumbs.png` | Six alchemy sheets, listed in `effects.json`: `brew-bubbles` (green bubbles rising from the cauldron, loops), `brew-ready` (a gold glint, loops), `mend-burst` (dust and stars when the bench is mended), `drink-heal` (hearts), `drink-mana` (drops), `eat-crumbs` | Drawn by `scripts/tower.py` (`npm run tower`) with the helpers and rules of `scripts/hitfx.py`. Stand-ins until they are made in PixelLab's effects workbench. |
| `assets/ui/kit/icon_honey.png`, `icon_salt.png`, `icon_pie.png` | Item icons for the three store goods the kit had none for | Drawn by `scripts/icons.py` (`npm run icons`) from text art in the kit's colours, and added to `kit.json`. Stand-ins. |
| `assets/ui/fonts/` | Jersey 10 and Silkscreen | SIL Open Font License. |
| `assets/ui/title/` | `logo.png`, the Spellhaven logo (a hanging wooden inn sign with a rune ring behind it, lettering drawn by hand, stroke by stroke, with swirls, stars and a violet spell-light glow, two lanterns, ivy and a sleeping cat), `shine.png`, the letters alone in white for the shimmer that sweeps over them, `sparkle.png`, four 11px frames of a star for the title's twinkles and fireflies, and `smoke.png`, four 12px frames of a chimney puff | Built by `scripts/title.py` (`npm run title`). Wes picked the direction (the inn sign combined with the arcane ring, made cozier, with hand-shaped letters); the drawing is Claude's. |
| `assets/fx/` | Eight spell effect sheets with no character drawn in, and `effects.json` (frame size, count, columns, fps, loop, anchor point, layer): rune cast circle (ground and motes), staff glow, fireball shot and impact, water sprinkle, heal ring and plus | Drawn in the game by Fireball, Sprinkle, Heal and the cast circle every spell shares. The staff glow is not used yet (its staff-tip position is only known for the south-facing mage), and the heal's green body outline is meant to be drawn by the engine and is not yet. |
| `assets/fx/` (empowered spells) | Five sheets for the same rune twice: `great-fireball-shot` and `great-fireball-impact` (the fireball's, bigger, with three tongues, a white-hot core and a shock ring), `downpour` (a rain cloud, rain and a puddle over the target), `overgrowth` (vines twisting up out of a ring, with leaves) and `gale` (a cone of wind with leaves in it, turned to the way the mage faces) | Made in PixelLab's effect workbench from the earlier effects and its stock parts, Claude's pick and not reviewed yet. The gale's cloud has no black outline. |
| `assets/fx/` (the other spells) | Nine sheets, one or two per spell, shared with no other spell: `sprout` (shoots pushing up out of the soil at the target), `gust` (a crescent of wind, turned to the way the mage faces), `steam` (a scalding cloud bursting out around him), `magma-shot` and `magma-impact` (a dark molten lump, then rock bursting into a cooling pool), `flame-gust` (a breath of fire, turned to the way he faces), `mist` (a low drifting bank), `sandstorm` (sand billowing out and scattering) and `fizzle-puff` (a grey puff at the staff) | Made in PixelLab's effect workbench from its stock parts with the Inkwell colour ramps, Claude's pick and not reviewed yet. They replaced the recoloured placeholder sheets. The gust has only a partial outline. |
| `assets/fx/hit-*.png`, `death-puff.png`, `warn-ring-*.png`, `spore-*.png`, `notice-mark.png` | Thirteen hit-feel sheets, also listed in `effects.json`: an impact spark per element (force, fire, water, earth, wind), a tick for light hits, the ground ring under a big hit, the puff where a monster dies, two sizes of warning ring, the Capling's glob and its shadow, and the "!" over a monster that noticed someone | Placeholders. Drawn by `scripts/hitfx.py` (`npm run hitfx`) in the Inkwell palette with a 1px black outline, following Spell VS Steel's rule that frame 0 of an impact is the hit frame. To be replaced by sheets made in PixelLab's effects workbench. |
| `assets/audio/sfx/`, `assets/audio/sounds.json` | 31 sound effects (mono MP3, 0.1 to 1.4 seconds) and the table that names them: file, volume and an optional playback rate | First picks, chosen by Claude without being listened to by a person. See [Sound and music](#sound-and-music). |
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

Drop the file in the right folder; `src/assetUrls.ts` picks up every `.png`, `.ttf` and `.json` under `assets/` on the next build. It then shows in the asset lab (F2 in the dev build, see [ARCHITECTURE.md](ARCHITECTURE.md#asset-lab)) with no further step: look at it there, and tweak its numbers there when it has a JSON entry. Paths are relative to `assets/`. A new effect sheet also needs an entry in `assets/fx/effects.json` (`tests/spells.ts` checks that every entry's layout adds up, and `tests/data.ts` that every sheet a spell names exists and that no two spells share one). Source art that gets processed goes in `art-src/` with a script in `scripts/`. Art drawn by a script (`scripts/hitfx.py`, `scripts/tower.py`, `scripts/icons.py`) is written straight into `assets/` and committed. Then add or update its row in the table above, with where it came from and whether it is a placeholder.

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
| `dodge` | The mage starts a dodge step | A quick cloth whoosh, a robe swishing through air |
| `interact` | The interact key reaches something | One bright bubbly pop |
| `area-change` | Walking into another area | A soft whoosh with a door creak |
| `rune-select` | A rune is pressed | One glassy crystal ping |
| `coin`, `pickup` | A reward with gold, with items | A two-note chime; a rising three-note blip |
| `ui-open`, `ui-close` | A menu opens, or closes by cancel. One file: close plays it slower | A two-note descending synth blip |
| `ui-move`, `ui-confirm` | The menu cursor moves; a menu closes by confirm | A tiny tick; a two-note rising chirp |
| `fizzle` | A cast fizzles | A sad descending sputter |
| `request-done` | A request is finished | A short fanfare |
| `request-new`, `request-spoiled` | A request is taken; a request is spoiled | A paper rustle, then a bright two-note rising chime; two descending soft marimba notes ending in a dull thud |
| `drink`, `eat` | The mage finishes a potion, or food | A cork pop and two gulps; two crunchy bites |
| `brew-start`, `brew-ready`, `repair` | A brew begins; a potion is ready; the bench is mended | A plop into a cauldron and a fizz; a glass ding with a shimmer; three hammer taps and a chime |
| `day-start`, `talk` | Nothing yet: for a new morning and villager talk blips | Four soft bell notes; one short voice blip |

Known rough edges: `footstep` is 0.47 seconds long, which is long for a step; `mage-hurt`, `rune-select` and `area-change` came out very quiet and were raised a lot, so they may be noisy. Volumes in the two tables are guesses.

### ElevenLabs ids

All in the flow `kIqzHoYzVJDHQNH1greC` ("Game sound set"). Generation ids:

- Music: town-day `z8ynjbmEthDNSp3WqnaY`, town-night `v4N8E3l0XPF3A40JhrZg`, forest `8lqEi7mkdwbKmm2pc5jN`, defense-night `ih6Zt9Q7RCxJ6zGoNBHz`.
- Spells: cast-charge `72wRYSabj5JgwGAADuuY`, spell-fire `aLzEeydXnY4riXypifTe`, spell-water `kmcMMh7H18w8eiXBIqoz`, spell-earth `Kt36ZDLr6nyXYkQzyGkF`, spell-wind `ZnIZAdhpTcMY0MIos0hw`, spell-heal `gsQ8yjY7ibDQxmgzWhId`, impact-fire `CNkzIxJNUB28FlGLzsHR`, fizzle `GJmrdGlRrN4UhYpiTIEM`.
- Actors and the world: hit `FCS1gvcWKzsRrA2e9hPC`, monster-die `9qHUqR6cXq9pbdw3xgz4`, mage-hurt `Oa9x95mClj6M67TUT9GF`, footstep `HAHnHWuyTFk48vSbORU8`, dodge `cN2VIEzE86ivsIuDzu6t`, interact `TIAF5sSvbUs9ulTS5qDw`, area-change `3Q3ygJYS6fp9QjgT0oQw`, rune-select `szTJxcW5O2aWvcGcOL4L`, talk `8wlPQZV1JRWu4RL9ILnp`, day-start `kAF2AQL6QBozBxgfF2BH`.
- Rewards and menus: coin `5z9x6F1G8YrthJ1mZHr5`, pickup `IMhAUU9lOBQDv3GM8HWt`, request-done `lnWBUBENPFpgywnU7xSR`, ui-open `igufjJrL7WZ9AbjgUUvh`, ui-move `6ncH7igTNSPQomiZzeEq`, ui-confirm `Y1Z9XFL01ckn0coE3r4P`, request-new `QdkAGmdSnnOaMQfBaLrC`, request-spoiled `A3jNugheRDmi5NAYqVG3`.
- Alchemy and eating (one take each, not listened to by a person): drink `NAxKdTDXuhKGvazgLWaG`, eat `9TdPtZu7rduLp44hOPFj`, brew-start `RLtlm6LUaouXF7Cb40UH`, brew-ready `KYALw9tPrUTvQ3WdTe7f`, repair `7nfk8tWSw7TtuFjJBaQn`.

## PixelLab ids

- Mage (final look, 8 directions): character `c48ffc83-a9c7-4810-b610-631bc2b2dbfa`. Walk animation group `0ce90d18-27ae-4c11-9f91-73c09eb749ff`, cast (the throw) `b5a5d6a3-a60d-4e26-834a-0d9a49c96448`, channel `b856404b-6e9c-4a59-8e84-daeda98731ed` (north row from `2747771f-21b4-4a2a-821d-abbfb17b15ed`), cast-walk `408e43b1-3740-43f8-a4b5-61f0ddc905dd`, cast-strafe `84758c71-07ec-44bd-9497-6575510a07cb`, dodge step (custom v3 animation, 4 frames) `591b634e-c716-4e24-b52e-37c231d8eddb`, knockout (template `falling-back-death`) `c3f9f344-ae80-4ad3-95e8-fcffc20aedce`, eating and drinking (custom v3 animation, 6 frames) `5f094948-6fd5-4699-b295-3f321d732407`.
- Empowered spell effects (PixelLab My effects): great fireball shot `535d691c-e6d1-43a0-9ce3-ab1e003eddef`, great fireball impact `16949019-e5a8-4aa1-be9c-d24e450c5534`, downpour `5344e0d5-c289-4261-a9a2-45b7365ebd36`, overgrowth `48076af3-c15d-469e-9bc4-2f50729cce17`, gale `401d2f34-f848-4dc6-9641-04f77a5f2bac`.
- The other spell effects (PixelLab My effects): sprout `613c29a7-606d-40a9-90dc-d846ec48bd69`, gust `1cc69582-51a7-4281-8614-14d8480e4cfd`, steam `e85732cf-c50b-419a-b1ab-c83b208064b2`, magma shot `0ef8783f-f6f9-4123-a41b-ef26087d168c`, magma impact `f05696d2-954f-457b-aea2-0dea1489b2f9`, flame gust `ea85f646-3d9c-4c53-805b-777585e9146a`, mist `09856047-a15a-4fa8-9d6d-52aed088b9e1`, sandstorm `78396457-8927-4cfb-9bce-ee282c057389`, fizzle `de5f85fe-70ff-439e-b4f6-e94af1067ce5`.
- Style anchor for new characters: `ebcc969e-b18a-47dd-9d53-44b9c17c3d48`.
- Villagers: Maren `b409a1a7-3382-4249-9e13-8bbd3d3d9d71`, Tobin `d4c82b14-011f-4906-8485-25342f382d5f`, Isolde `d5332704-d5b6-412d-87f6-30208216fced`, Wick `d2c76e2f-f8c7-4e9f-be1e-40865d82916a`, Old Fen `e0fadc78-3a7f-4bcf-9a3e-6fe42ffe3d88`. Each has a walk animation (skeleton template `walking-6-frames`, all 8 directions): Maren group `85d3ee4a-acce-429b-98a5-c10679fae821`, Tobin `d2a7fc19-eb87-4df3-b130-744fdb78a710`, Isolde `2a9a2169-b4d8-4a62-843b-fe078b71956f`, Wick `cf2d8077-63f8-4625-bf53-053cc2e05d38`, Old Fen `58e9cf3b-03b5-43cc-aee2-b4e94db39ab3`. The sheets were taken from PixelLab's inline previews, like the mage's.
- Monsters: Bramble Imp `d50b2077-064a-4837-b50d-f7988bddc54f`, Capling `62714706-3f46-44b9-a72c-3331540627da`, Lantern Shade `5d6a157d-3350-472d-b2e8-448bd24997c7`. Their clips are custom v3 animations, south only, named on each character: Imp `idle`, `scurry` (walk), `coil` (wind-up), `attack`, `flinch` (hurt), `death`; Capling and Shade `idle`, `walk`, `windup`, `attack`, `hurt`, `death`. Each strip drops the still frame PixelLab puts first.
- Tilesets (32px, chained on grass tile `cf85d77f-063d-45bd-9ca5-806e0bab831a`): grass and dirt `0a52b5ed-30dd-4832-bdaf-1896da66fc59`, grass and cobble `782640ef-8b64-425c-bd8a-9bfcb8339cce`, water and grass `c21a129b-e334-4439-bf74-646428661a47`, grass and forest floor `51c18e56-4c2f-4e39-bbb3-d9a57630c265`.
- Forest props and plants (pixflux images, job ids): pine `1e1735ac-6d34-47ae-baa0-b86f2250adc3`, bush `4e495093-283a-4819-bc99-bfd1510fd22b`, rock `1d51444f-0d29-46e7-a6c1-c67cb697d7d5`, stump `eb1e162d-e5e4-4af1-90c7-8d408c61f46a`, signpost `812da67f-935d-40b5-a5a9-1544ba2b75b9`, herb `1641bd7d-06bf-44d9-8ad9-aa1e2d1efece`, picked herb `b9a290dc-21f1-4212-89d6-d1d5e1792845`, redcaps `d1a5c856-4806-41b9-9290-02885af58f1e`, picked redcaps `c64b171d-ab0c-4d49-a793-675ec0818520`.
- Request props (pixflux images, job ids; sources in `art-src/requests/`): lantern `b7308248-020a-4b21-87d7-51d2ba81bc1e`, plot `8d0e0549-1b65-48d7-bb6c-80e35e68df1e`, hearth `12421806-f9e0-4107-91a7-005d2dc4bef0`, forge `0b96717a-37ba-4cd4-9f44-11446dd9e356`, cabbages `6db0df0e-91c4-45cd-b1c5-f2f1c334e037`, cat `ce72bab5-58b7-4a1e-9ff3-86a2bcf61b3e`, cat on the roof `5b6fecad-81b4-4187-bcd7-9597a8a62e13`, fallen tree `6b7e8d08-f1cd-450d-83dc-749377cfc840`, deadwood `021f9d14-5f0c-4c67-bfc6-ef8692beb4b9`, picked deadwood `dc4fbc53-438a-4543-a7f5-ba4791d72955`.
- Store and tower room (pixflux images, job ids): stall `233bea12-5121-4972-8fbf-b21db5f715f4`, bench `37f01b10-d658-4629-a57c-2e00f838fb9d`, bed `334ff9e9-2fd7-4700-bd04-e03a20ef5902`, bookshelf `1df0ac14-dff2-4dc8-a2fa-b19b8b846e16` (its right side squared off by mirroring the left), doormat `6f9d3564-c6c9-41bf-bc38-f0c6249a140c`, plank tile `532eb32a-2a7c-4c15-9c6b-411f9a1fec27`, wall brick `e6e08df8-98f3-4cc1-b5d3-8621a757c1c8`, window `c023078b-3a0f-4e28-a0da-223c589e7ce4`.
