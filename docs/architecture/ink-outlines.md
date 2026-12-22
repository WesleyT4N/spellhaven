# Ink outlines

Characters, monsters, props and plants are drawn with a dark outline around their outside edge, on top of the line the art already has. The added line is thin and tinted: a dark shade of each sprite's own colours. It is looks only, and it is not painted into the files: the game makes an inked copy of each sprite once, while it runs, so new art gets the same line with no work and the line can be changed for everything at once. Opening the page does not wait for the copies. A sprite's copy is made the first time it is drawn, and the rest are made a few at a time in the background, so most are ready before they are needed.

```mermaid
flowchart LR
  rule["assets/ink.json<br/>color, corners, tint, folders, skip, styles"] --> ink
  imgs["decoded PNGs<br/>engine/assets.ts"] --> set["inkImages (assets.ts), at boot<br/>sets the rule and queues<br/>every image it names"]
  set --> some["inkSome, on a timer<br/>4 ms sittings between frames<br/>until the queue is empty"]
  some --> one["inkOne<br/>the image on one shared scratch canvas<br/>one pixel bigger on every side, read back"]
  one -- "pixels" --> outline["inkOutline (engine/ink.ts, pure)<br/>every clear pixel touching the art becomes ink,<br/>in the style inkStyle gives that path"]
  outline --> copies["inked copies, by path<br/>each an ordinary canvas"]
  copies --> drawable["drawable(path)<br/>the inked copy, or the plain file"]
  drawable -- "named but not inked yet:<br/>ink it now" --> one
  drawable --> gfx["gfx.ts: sprite, cell"]
  drawable --> lab["asset lab: Sprites and Animations tabs"]
  gfx --> play["play scene, shadows, hit flash, talk portrait"]
```

- `assets/ink.json` says what is inked and how. `folders` (`characters/`, `villagers/`, `monsters/`, `props/`, `plants/`) and `skip` (`props/tower-room.png`, which is a whole room, `props/tower-window.png`, which is part of its wall, the workshop's `props/tower-workshop-room.png`, the top floor's `props/tower-top-room.png`, `-window.png` and `-rain.png` for the same reasons, and the plot soil sheets `props/plot-soil.png` and `plot-soil-wet.png`, whose cells reach their edges so beds join and which draw their own lip) pick the images; tiles, effects and the UI are not inked. The line is `color`, `corners` (true also inks pixels that touch the art only at a corner, a rounder and heavier line; off) and `tint`. A tint of 0 is the flat colour. A tint of 1, which is what everything has, makes each ink pixel a dark shade of the art within three pixels of it, leaving out pixels that are already dark line, so the mage's robe gets a deep blue line, a bush a deep green one and a roof a deep red one. Where the art beside it is all dark line already, the ink is the flat colour.
- An optional `styles` object changes the line for paths that start with a prefix, and the longest prefix wins (`inkStyle`): `"monsters/": { "tint": 0 }` would give monsters a flat black line, `"props/tower.png": { "corners": true }` one sprite a heavier one. Nothing uses it today.
- `inkImages(rule)` sets the rule and queues every loaded image it names; it inks nothing itself. `drawable(path)` inks a named sprite on the spot the first time it is asked for it. `inkSome` works through the queue in sittings of at most 4 ms, 16 ms apart on a timer, skipping any image already inked, until none is left. Each copy is made by drawing the image onto one shared scratch canvas (`willReadFrequently`, since its pixels are read back), running the outline over its pixels, and putting them on a new ordinary canvas, which is the copy. Calling `inkImages` again (the asset lab does when `ink.json` changes) throws every copy away and starts over with the new rule.
- Each inked copy keeps a one-pixel clear border, so a sprite trimmed to its pixels (the buildings) still gets its whole outline. `sprite` draws the copy one pixel up and left, so the art lands where it always did and the outline falls just outside the sprite's box. Nothing about feet points, collision or layout changes.
- `cell` draws the same cell of the inked sheet. A frame's outline stays inside its own cell as long as the frame leaves one clear pixel around itself, which every character sheet does and `tests/ink.ts` checks, so no outline is cut off or shows in the next frame.
- Everything that draws through `sprite` and `cell` gets the outline, so a character's ground shadow and white hit flash are those of the inked sprite. Code that reads `assetImage` (effects, UI) gets the plain file.
- On the [HD stage](hd-stage.md) sprites stand as cards with these inked copies. A model wears the plain file with its drawn outer outline taken off (`stripOutline` in `engine/ink.ts`: a dark pixel at the edge of the art becomes clear, two passes over, so a line up to two pixels thick goes and lines inside the art stay), and the stage draws the model's outline itself (see [Ink](hd-stage.md#ink)).
- `setInk(false)` turns the copies off (the asset lab's before and after). Wes picked the thin tinted line from four options; the base colour and how dark the tint is are Claude's picks.
