# Assets

Art and audio are real files under `assets/`, read through one registry, `src/engine/assets.ts`. What each folder holds, where it came from and what is still a placeholder is in [ASSETS.md](../ASSETS.md).

```mermaid
flowchart TD
  files["assets/**/*.png, sfx/*.mp3"] --> packs["scripts/assetPacks.ts, in a build<br/>4 pictures (WebP), 1 sound file,<br/>and where each file is in them"]
  packs --> glob["src/assetUrls.ts<br/>virtual:asset-files, import.meta.glob"]
  rest["music, ambience, *.ttf, *.glb"] --> glob
  files -. "dev server: each file by itself" .-> glob
  meta["assets/**/*.json<br/>mage.json, effects.json, kit.json"] --> glob
  glob --> reg["engine/assets.ts, the one registry<br/>assetBytes, assetData, assetImage,<br/>assetPaths, assetDataPaths"]
  reg --> boot["main.ts boot<br/>loadImages() + loadModels() + loadUiFonts(),<br/>then inkImages(ink.json) sets the rule"]
  boot --> draw["drawing code reads images synchronously<br/>sprite and cell (inked copy, made on first draw if not ready),<br/>assetImage('ui/kit/panel.png') for the plain file"]
  meta -- "effects.json imported directly" --> fxts["game/fx.ts<br/>needs frame counts in Node too"]
  meta -- "sounds.json, music.json, ambience.json imported directly" --> snd["scenes/sound.ts"]
  reg -- "assetBytes('audio/sfx/hit.mp3')" --> audio["engine/audio.ts<br/>decodes once the pictures are in, plays from the first key press or touch"]
```

- A phone pays a round trip for each file it asks for, so a build asks for few. `scripts/assetPacks.ts` puts every PNG onto one of four pictures 2048 pixels wide (`ui`, `people`, `monsters`, `props`, by folder: `pageOf`), kept as lossless WebP, and the short sounds end to end in `sfx.mp3`. Code still names a sprite by its own path. `loadImages` decodes the four, `assetImage` cuts a sprite out of its picture the first time it is asked for (an inked sprite's copy is made straight from the big picture), and `assetBytes` cuts a sound out of the sound file. The dev server hands over every file by itself, so an edited sprite shows at once. [ASSETS.md](../ASSETS.md#how-a-build-ships-them) has the rest.
- The page opens on the logo, where the title screen has it, over the four runes lighting in turn (`#opening` in `index.html`, whose pictures are in the page itself, so it shows with the first bytes). The page asks for the four pictures and the fonts beside the code (`<link rel="preload">`), and the sounds wait until the pictures are in. `main.ts` takes the opening picture away as it draws its first frame.
- `main.ts` waits for every picture to decode and for the UI fonts (`loadUiFonts`) before the first scene, so drawing never waits on a load. It does not wait for the inked copies; see [Ink outlines](ink-outlines.md).
- In Node nothing is registered: every lookup comes back empty and nothing draws. That is why `src/game/` must not need images. The one piece of asset data the rules need, `assets/fx/effects.json`, is imported as a module by `game/fx.ts` and not through the registry. The content tables in `src/game/data/` are TypeScript for the same reason.
- A missing image draws nothing (`sprite`, `cell` and `nineSlice` skip it). Only the HUD bar fills throw.
- `sprite` and `cell` draw a sprite's inked copy when it has one; `assetImage` is always the file as it is. See [Ink outlines](ink-outlines.md).
