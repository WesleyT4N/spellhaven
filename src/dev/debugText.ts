// The dev overlay's text (the ` key), over the boxes devBoxes.ts draws in the world: where the game is, the last
// few events, and what the boxes' colours mean. Dev build only: devMenus.ts puts it in scenes/devSeam.ts.
import { H, type Ctx } from '../engine/gfx';
import { DEV_BOX_LEGEND } from '../scenes/devBoxes';
import type { PlayScene } from '../scenes/play';
import { label } from '../scenes/ui';
import { describe, formatEvent } from './ascii';

export function drawDebugText(c: Ctx, scene: PlayScene): void {
  const lines = [...describe(scene.world).split(' | '), ...scene.recent.map(r => `${r.step}: ${formatEvent(r.event)}`.slice(0, 90))];
  lines.forEach((line, i) => label(c, line, 142, 18 + i * 12, { size: 12, outline: true }));
  // what the boxes drawn over the world mean, each line after a square of its colour, down the left side above the key hints
  DEV_BOX_LEGEND.forEach((l, i) => {
    const y = H - 82 - (DEV_BOX_LEGEND.length - i) * 11;
    c.fillStyle = '#000'; c.fillRect(8, y - 7, 8, 8);
    c.fillStyle = l.color; c.fillRect(9, y - 6, 6, 6);
    label(c, l.text, 20, y, { size: 12, outline: true });
  });
}
