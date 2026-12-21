# Assets

Art and audio are real files under `assets/`, read through one registry, `src/engine/assets.ts`. What each folder holds, where it came from and what is still a placeholder is in [ASSETS.md](../ASSETS.md).

```mermaid
flowchart TD
  files["assets/**/*.png, *.ttf, *.mp3"] --> glob["src/assetUrls.ts<br/>Vite import.meta.glob ?url"]
  meta["assets/**/*.json<br/>mage.json, effects.json, kit.json"] --> glob
  glob --> reg["engine/assets.ts, the one registry<br/>assetUrl, assetData, assetImage,<br/>assetPaths, assetDataPaths"]
  reg --> boot["main.ts boot<br/>loadImages() + loadFont(),<br/>then inkImages(ink.json) sets the rule"]
  boot --> draw["drawing code reads images synchronously<br/>sprite and cell (inked copy, made on first draw if not ready),<br/>assetImage('ui/kit/panel.png') for the plain file"]
  meta -- "effects.json imported directly" --> fxts["game/fx.ts<br/>needs frame counts in Node too"]
  meta -- "sounds.json, music.json, ambience.json imported directly" --> snd["scenes/sound.ts"]
  reg -- "assetUrl('audio/sfx/hit.mp3')" --> audio["engine/audio.ts<br/>decodes as the page opens, plays from the first key press or touch"]
```

- `main.ts` waits for every PNG to decode and for the UI fonts (`loadUiFonts`) before the first scene, so drawing never waits on a load. It does not wait for the inked copies; see [Ink outlines](ink-outlines.md).
- In Node nothing is registered: every lookup comes back empty and nothing draws. That is why `src/game/` must not need images. The one piece of asset data the rules need, `assets/fx/effects.json`, is imported as a module by `game/fx.ts` and not through the registry. The content tables in `src/game/data/` are TypeScript for the same reason.
- A missing image draws nothing (`sprite`, `cell` and `nineSlice` skip it). Only the HUD bar fills throw.
- `sprite` and `cell` draw a sprite's inked copy when it has one; `assetImage` is always the file as it is. See [Ink outlines](ink-outlines.md).
