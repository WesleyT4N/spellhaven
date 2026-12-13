# Assets

What art is in the repo, where it came from, and what is still a placeholder. The art style is Inkwell Cartoon (bold black outlines, flat colour); the UI is the wood and parchment kit. Characters, tiles and eight of the effects were made in PixelLab; nine more effect sheets are placeholders recoloured from those; props are PixelLab images with the Inkwell palette; the UI kit was drawn by code.

| Folder | What | Status |
| --- | --- | --- |
| `assets/characters/mage/` | The mage: `idle.png` (8 directions, 48px), and four clips of 8 rows of 6 frames in 64px cells: `walk.png`, `cast.png` (the throw, for spells that fly), `channel.png` (staff raised, for sprays and auras; plays once and holds) and `cast-walk.png` (the slow shuffle during a cast); `mage.json` (layout) | Final look. Each casting action has its own clip. The throw has a small flame baked into the hand, which suits the two spells that use it (Fireball and the magma shot, both fire). The west row of the channel is the east row mirrored, and its north row comes from a second PixelLab run. No idle animation yet. |
| `assets/villagers/` | The starting five, facing south only: Maren, Tobin, Isolde, Wick, Old Fen | One frame each. No other directions or animations yet. |
| `assets/monsters/` | Bramble Imp, Capling, Lantern Shade, facing south only | The three monsters are confirmed. One frame each, standing still. |
| `assets/tiles/` | Four 16-tile terrain atlases (32px): dirt, cobble, water, forest floor, each blended with grass | Built by `scripts/tiles.py` from the previews in `art-src/tiles/`. Four tiles per atlas are derived, see below. |
| `assets/props/` | Tower, hut, tree, well, request board; and for the forest a pine, bush, rock, stump and signpost | In use. The five forest props are PixelLab images made with the palette of the existing art, Claude's pick and not reviewed yet. |
| `assets/plants/` | Gathering spots, 32px: `herb.png` and `shroom.png` (ready to pick), `herb-picked.png` and `shroom-picked.png` (growing back) | In use. PixelLab images with the same palette. Placeholders: what grows in the forest is not decided. |
| `assets/ui/kit/`, `assets/ui/kit.json` | The 49-sprite wood and parchment UI kit, with sizes, 9-slice margins, colours and fonts | The style is decided. The rune names and icons (Ember, Tide, Root, Gale) are placeholders. There is no art for a locked rune: the HUD shows the empty rune stone. |
| `assets/ui/fonts/` | Jersey 10 and Silkscreen | SIL Open Font License. |
| `assets/fx/` | Eight spell effect sheets with no character drawn in, and `effects.json` (frame size, count, columns, fps, loop, anchor point, layer): rune cast circle (ground and motes), staff glow, fireball shot and impact, water sprinkle, heal ring and plus | Drawn in the game by Fireball, Sprinkle, Heal and the cast circle every spell shares. The staff glow is not used yet (its staff-tip position is only known for the south-facing mage), and the heal's green body outline is meant to be drawn by the engine and is not yet. |
| `assets/fx/` (placeholders) | Nine more sheets with entries in `effects.json`: `sprout-spray`, `gust-spray`, `flame-spray` (from the water sprinkle), `mist-ring`, `gale-ring`, `dust-ring` (from the heal ring), `magma-shot`, `magma-impact` and `fizzle-puff` (from the fireball) | **Placeholders.** Made by `scripts/fx_recolor.py` (`npm run fx`), which copies an existing sheet and swaps its colours for another ramp of the Inkwell palette. They stand in for the seven spells and the fizzle that have no effect art of their own; replace each with real art and delete its line in the script. |
| `docs/town-mock.png` | The art thread's town mock-up that the map layout is modelled on | Reference only. |

## How a build ships them

```mermaid
flowchart LR
  files["assets/**/*.png, *.ttf"] --> glob["src/assetUrls.ts<br/>(Vite import.meta.glob ?url)"]
  meta["assets/**/*.json"] --> data["bundled as data<br/>(mage.json, effects.json, kit.json)"]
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

Drop the file in the right folder; `src/assetUrls.ts` picks up every `.png`, `.ttf` and `.json` under `assets/` on the next build. Paths are relative to `assets/`. A new effect sheet also needs an entry in `assets/fx/effects.json` (`tests/spells.ts` checks that every entry's layout adds up, and `tests/data.ts` that every sheet a spell names exists). Source art that gets processed goes in `art-src/` with a script in `scripts/`. (`scripts/fx_recolor.py` is the exception: its sources are the shipped sheets in `assets/fx/` themselves.) Then add or update its row in the table above, with where it came from and whether it is a placeholder.

## Derived terrain tiles

PixelLab's full 16-tile sheets could not be downloaded when this was set up, only a 4 by 4 sample map of each tileset. That sample holds 12 of the 16 corner combinations. `scripts/tiles.py` makes the other four: two inner corners are mirror images of the two that exist, and the two diagonal tiles are stitched from quarters. The mirrored ones are used by the town map and look fine; the diagonals look rough, so the maps avoid them (`tests/area.ts` checks). Swap in the real sheets when they can be downloaded.

## PixelLab ids

- Mage (final look, 8 directions): character `c48ffc83-a9c7-4810-b610-631bc2b2dbfa`. Walk animation group `0ce90d18-27ae-4c11-9f91-73c09eb749ff`, cast (the throw) `b5a5d6a3-a60d-4e26-834a-0d9a49c96448`, channel `b856404b-6e9c-4a59-8e84-daeda98731ed` (north row from `2747771f-21b4-4a2a-821d-abbfb17b15ed`), cast-walk `408e43b1-3740-43f8-a4b5-61f0ddc905dd`.
- Style anchor for new characters: `ebcc969e-b18a-47dd-9d53-44b9c17c3d48`.
- Villagers: Maren `b409a1a7-3382-4249-9e13-8bbd3d3d9d71`, Tobin `d4c82b14-011f-4906-8485-25342f382d5f`, Isolde `d5332704-d5b6-412d-87f6-30208216fced`, Wick `d2c76e2f-f8c7-4e9f-be1e-40865d82916a`, Old Fen `e0fadc78-3a7f-4bcf-9a3e-6fe42ffe3d88`.
- Monsters: Bramble Imp `d50b2077-064a-4837-b50d-f7988bddc54f`, Capling `62714706-3f46-44b9-a72c-3331540627da`, Lantern Shade `5d6a157d-3350-472d-b2e8-448bd24997c7`.
- Tilesets (32px, chained on grass tile `cf85d77f-063d-45bd-9ca5-806e0bab831a`): grass and dirt `0a52b5ed-30dd-4832-bdaf-1896da66fc59`, grass and cobble `782640ef-8b64-425c-bd8a-9bfcb8339cce`, water and grass `c21a129b-e334-4439-bf74-646428661a47`, grass and forest floor `51c18e56-4c2f-4e39-bbb3-d9a57630c265`.
- Forest props and plants (pixflux images, job ids): pine `1e1735ac-6d34-47ae-baa0-b86f2250adc3`, bush `4e495093-283a-4819-bc99-bfd1510fd22b`, rock `1d51444f-0d29-46e7-a6c1-c67cb697d7d5`, stump `eb1e162d-e5e4-4af1-90c7-8d408c61f46a`, signpost `812da67f-935d-40b5-a5a9-1544ba2b75b9`, herb `1641bd7d-06bf-44d9-8ad9-aa1e2d1efece`, picked herb `b9a290dc-21f1-4212-89d6-d1d5e1792845`, redcaps `d1a5c856-4806-41b9-9290-02885af58f1e`, picked redcaps `c64b171d-ab0c-4d49-a793-675ec0818520`.
