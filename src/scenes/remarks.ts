// Villager remarks: the short line a villager says over their head when a spell leaves them Wet or Muddy
// ('villager-remark', talk.ts), and what they say to each other as they pass news on ('gossip', gossip.ts), and what one
// who saw the mage do something makes of it ('witnessed'). It types out with their babble voice, follows them as they walk, and fades.
// Looks only: the play scene owns the list, and it is not part of the World or saved.
import { H, view, type Ctx } from '../engine/gfx';
import type { GameEvent } from '../game/events';
import type { Actor } from '../game/actors';
import { wrap } from './overlays/wrap';
import { Babbler, voiceFor } from './sound';
import { icon, kit, label, lineH, panel, uiFont } from './ui';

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
/** The room between the message box's edge and its letters, how far its tail reaches up over its bottom edge, and the gap kept to the screen's sides. */
const PAD_X = 8, PAD_Y = 5, TAIL_UP = 2, MARGIN = 4;

/** Somebody says a line over their head, in place of the one they were saying. */
export function say(list: Remark[], who: string, line: string): void {
  const at = list.findIndex(r => r.villager === who);
  if (at >= 0) list.splice(at, 1);
  list.push({ villager: who, line, t: 0, voice: new Babbler(voiceFor(who)) });
}

/** Start the remarks a step's events call for. */
export function remarksFromEvents(list: Remark[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'villager-remark' || e.type === 'gossip' || e.type === 'gossip-reply' || e.type === 'witnessed') say(list, e.villager, e.line);
  }
}

/** Letters of a remark shown `t` steps in. */
const shown = (r: Remark, t: number): number => Math.min(r.line.length, Math.floor(t / REMARK_TYPE));

/** Age every remark one step, babbling the letters that appear if its speaker is on the screen (`inView`), and drop the finished ones. */
export function stepRemarks(list: Remark[], inView: (villager: string) => boolean): void {
  for (const r of list) {
    if (inView(r.villager)) r.voice.step(r.line, shown(r, r.t), shown(r, r.t + 1));
    r.t++;
  }
  for (let i = list.length - 1; i >= 0; i--) { const r = list[i]; if (r && r.t >= lasts(r)) list.splice(i, 1); }
}

/** Puts a map point on the screen: one over someone's head is given with `by`, the y where they stand. */
type OnScreen = (x: number, y: number, by?: number) => { x: number; y: number };
/** Where the foot of a speaker's message box is on the screen, and whether that is in the picture at all. */
export function overHead(a: { x: number; y: number }, cam: { x: number; y: number }, at?: OnScreen): { x: number; y: number; seen: boolean } {
  const p = at ? at(a.x, a.y - OVER_HEAD, a.y) : { x: a.x - cam.x, y: a.y - OVER_HEAD - cam.y };
  return { x: p.x, y: p.y, seen: p.x >= 0 && p.x <= view.w && p.y >= 0 && p.y <= H };
}

/**
 * Each remark over its villager's head, in screen pixels: the letters typed so far, wrapped to short lines, in dark
 * ink on a box of the UI kit's paper whose tail points down at the speaker. `at` puts a map point on the screen; a
 * villager not on the map (another area) shows none. The box of one who stands near the side of the screen is moved in
 * to stay whole. `cam` is the top-left of the screen in map pixels, for when the HD stage is not drawing.
 */
export function drawRemarks(c: Ctx, list: readonly Remark[], actors: ReadonlyArray<Pick<Actor, 'id' | 'x' | 'y'>>, cam: { x: number; y: number }, at?: OnScreen): void {
  c.font = uiFont(SIZE);
  for (const r of list) {
    const a = actors.find(x => x.id === r.villager);
    if (!a) continue;
    const lines = wrap(r.line, WIDTH, s => c.measureText(s).width);
    const w = Math.ceil(Math.max(...lines.map(l => c.measureText(l).width))) + PAD_X * 2, h = lines.length * lineH(LINE) + PAD_Y * 2 - 3;
    const p = overHead(a, cam, at);
    const middle = Math.round(p.x - w / 2), top = Math.round(p.y - h);
    const left = p.x < 0 || p.x > view.w ? middle : Math.max(MARGIN, Math.min(view.w - MARGIN - w, middle));
    c.globalAlpha = Math.min(1, (lasts(r) - r.t) / REMARK_FADE);
    panel(c, 'bubble', { x: left, y: top, w, h });
    const tail = kit()?.sprites.bubble_tail?.w ?? 0;
    icon(c, 'bubble_tail', Math.max(left + MARGIN, Math.min(left + w - MARGIN - tail, Math.round(p.x - tail / 2))), top + h - TAIL_UP);
    // the letters typed so far, on the lines the whole remark wraps to, so words never jump as it types
    let left2 = shown(r, r.t);
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, left2));
      left2 -= l.length + 1;
      if (part) label(c, part, left + PAD_X, top + PAD_Y + (i + 1) * lineH(LINE) - 5, { size: SIZE });
    });
    c.globalAlpha = 1;
  }
}
