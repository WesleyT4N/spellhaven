// Villager remarks: the short line a villager says over their head when a spell leaves them Wet or Muddy
// ('villager-remark', talk.ts), and what they say to each other as they pass news on ('gossip', gossip.ts), and what one
// who saw the mage do something makes of it ('witnessed'). It types out with their babble voice, follows them as they walk, and fades.
// Looks only: the play scene owns the list, and it is not part of the World or saved.
import type { Ctx } from '../engine/gfx';
import type { GameEvent } from '../game/events';
import type { Actor } from '../game/actors';
import { wrap } from './overlays/wrap';
import { Babbler, voiceFor } from './sound';
import { kitColor, label, lineH, uiFont } from './ui';

export interface Remark {
  villager: string;
  line: string;
  /** Steps it has been showing. */
  t: number;
  voice: Babbler;
}

/** How long a remark shows at least, and after its last letter; how many steps it takes a letter to type out, and how long it fades at the end. */
const REMARK_STEPS = 180, REMARK_READ = 110, REMARK_TYPE = 2, REMARK_FADE = 20;
/** How long this one shows: a longer line stays longer. */
const lasts = (r: Remark): number => Math.max(REMARK_STEPS, r.line.length * REMARK_TYPE + REMARK_READ);
/** How far over a villager's feet it sits, the widest a line of it may be and its letter size, in screen pixels. */
const OVER_HEAD = 50, WIDTH = 170, SIZE = 14, LINE = 15;

/** Start the remarks a step's events call for; a villager's new remark replaces the one they were saying. */
export function remarksFromEvents(list: Remark[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type !== 'villager-remark' && e.type !== 'gossip' && e.type !== 'gossip-reply' && e.type !== 'witnessed') continue;
    const at = list.findIndex(r => r.villager === e.villager);
    if (at >= 0) list.splice(at, 1);
    list.push({ villager: e.villager, line: e.line, t: 0, voice: new Babbler(voiceFor(e.villager)) });
  }
}

/** Letters of a remark shown `t` steps in. */
const shown = (r: Remark, t: number): number => Math.min(r.line.length, Math.floor(t / REMARK_TYPE));

/** Age every remark one step, babbling the letters that appear, and drop the finished ones. */
export function stepRemarks(list: Remark[]): void {
  for (const r of list) {
    r.voice.step(r.line, shown(r, r.t), shown(r, r.t + 1));
    r.t++;
  }
  for (let i = list.length - 1; i >= 0; i--) { const r = list[i]; if (r && r.t >= lasts(r)) list.splice(i, 1); }
}

/**
 * Each remark over its villager's head, in screen pixels: the letters typed so far, wrapped to two short lines, in
 * cream on a dark tab like the flick fan's names. `at` puts a map point on the screen; a villager not on the map
 * (another area) shows none. `cam` is the top-left of the screen in map pixels, for when the HD stage is not drawing.
 */
export function drawRemarks(c: Ctx, list: readonly Remark[], actors: readonly Actor[], cam: { x: number; y: number }, at?: (x: number, y: number) => { x: number; y: number }): void {
  c.font = uiFont(SIZE);
  for (const r of list) {
    const a = actors.find(x => x.id === r.villager);
    if (!a) continue;
    const lines = wrap(r.line, WIDTH, s => c.measureText(s).width);
    const w = Math.ceil(Math.max(...lines.map(l => c.measureText(l).width))) + 10, h = lines.length * lineH(LINE) + 6;
    const p = at ? at(a.x, a.y - OVER_HEAD) : { x: a.x - cam.x, y: a.y - OVER_HEAD - cam.y }, left = Math.round(p.x - w / 2), top = Math.round(p.y - h);
    c.globalAlpha = Math.min(1, (lasts(r) - r.t) / REMARK_FADE);
    c.fillStyle = kitColor('ink');
    c.beginPath(); c.roundRect(left, top, w, h, 4); c.fill();
    // the tail, pointing down at the speaker
    c.beginPath(); c.moveTo(p.x - 4, top + h); c.lineTo(p.x + 4, top + h); c.lineTo(p.x, top + h + 5); c.closePath(); c.fill();
    // the letters typed so far, on the lines the whole remark wraps to, so words never jump as it types
    let left2 = shown(r, r.t);
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left2));
      left2 -= l.length + 1;
      if (part) label(c, part, left + 5, top + 3 + (i + 1) * lineH(LINE) - 3, { size: SIZE, color: 'cream' });
    });
    c.globalAlpha = 1;
  }
}
