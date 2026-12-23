// How a thing that waits for a certain spell answers one that lands on it: the parts of what was cast come up at the mage's
// feet, the right ones lit on a gold disc and the wrong ones dim and struck through, so he can work out the rest. They are at his
// feet and not over his head because that is where the toasts come ("New spell", and that is often the same cast).
import type { Ctx } from '../engine/gfx';
import type { World } from '../game/world';
import type { Mark } from './requestView';
import { iconCentred, kitColor } from './ui';

export interface Part { icon: string; right: boolean }
/** How long an answer shows, in steps. */
export const TOLD = 150;
/** How far in front of his feet it stands, how high its middle is over the ground there, from one part of it to the next, and how big a part is from its middle, in pixels. */
const FRONT = 44, HIGH = 18, APART = 30, ROUND = 14;

/** An answer `t` steps old, at the feet of the mage. */
export function answerMark(world: World, parts: readonly Part[], t: number): Mark {
  const x = Math.round(world.mage.x), y = Math.round(world.mage.y) + FRONT, up = Math.min(1, t / 10), a = Math.min(1, (TOLD - t) / 20);
  return { x, y, half: ((parts.length - 1) * APART) / 2 + ROUND + 2, draw: c => parts.forEach((p, i) => drawPart(c, p, x + Math.round((i - (parts.length - 1) / 2) * APART), y - HIGH - Math.round(up * 8), a)) };
}

function drawPart(c: Ctx, { icon, right }: Part, x: number, y: number, a: number): void {
  c.globalAlpha = a;
  c.fillStyle = kitColor('ink');
  c.beginPath(); c.arc(x, y, ROUND, 0, Math.PI * 2); c.fill();
  c.fillStyle = right ? '#ffe37a' : '#54435a';
  c.beginPath(); c.arc(x, y, 12.5, 0, Math.PI * 2); c.fill();
  c.globalAlpha = a * (right ? 1 : 0.55);
  iconCentred(c, icon, x, y);
  c.globalAlpha = a;
  if (!right) {
    for (const [color, w] of [[kitColor('ink'), 5], [kitColor('hp', '#c8352f'), 3]] as const) {
      c.strokeStyle = color; c.lineWidth = w;
      c.beginPath(); c.moveTo(x - 8, y + 8); c.lineTo(x + 8, y - 8); c.stroke();
    }
  }
  c.globalAlpha = 1;
}
