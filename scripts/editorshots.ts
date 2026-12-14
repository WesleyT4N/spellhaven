// The pictures the script editor's previews stand their text on: a screen's worth of the town square and of the
// tower room, taken from the real game so they follow the art. Run it again when the town or the tower changes.
//
//   npm run build
//   npm run editor:shots
//
// Writes script/editor/backdrop-town.png and backdrop-tower.png, each 640 by 384 (the game's screen).
import { writeFileSync } from 'node:fs';
import { openGame } from './drive.ts';

const W = 640, H = 384;
/** Each backdrop: the area, and the top-left corner of the screen's worth to cut from it (centred when the area is smaller than the screen). */
const SHOTS = [
  { name: 'town', area: 'town', x: 420, y: 268 },
  { name: 'tower', area: 'tower', x: 0, y: 0 },
];

const game = await openGame();
try {
  for (const s of SHOTS) {
    await game.run(`area ${s.area}`);
    const whole = await game.hook(r => r.areaShot() as string);
    const cut = await game.page.evaluate(async ([url, x, y, w, h]) => {
      const img = new Image();
      img.src = url as string;
      await img.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const c = canvas.getContext('2d')!;
      c.fillStyle = '#000';
      c.fillRect(0, 0, w as number, h as number);
      // an area smaller than the screen sits in the middle of it, as it does in the game
      const dx = img.width < (w as number) ? Math.round(((w as number) - img.width) / 2) : -(x as number);
      const dy = img.height < (h as number) ? Math.round(((h as number) - img.height) / 2) : -(y as number);
      c.drawImage(img, dx, dy);
      return canvas.toDataURL('image/png');
    }, [whole, s.x, s.y, W, H] as const);
    const path = `script/editor/backdrop-${s.name}.png`;
    writeFileSync(path, Buffer.from(cut.split(',')[1], 'base64'));
    console.log(`saved ${path}`);
  }
} finally {
  await game.close();
}
