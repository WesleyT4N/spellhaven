// Pickup notes: the small "+2 Herb" that floats up from a gathering spot. Looks only: the play scene owns the
// list, and it is not part of the World or saved.
import type { Ctx } from '../engine/gfx';
import { ITEMS } from '../game/data/items';
import type { GameEvent } from '../game/events';
import { requestTitle } from './requestView';
import { icon, label } from './ui';

export interface Note {
  text: string;
  /** UI kit sprite drawn to the left of the text. */
  icon: string;
  /** Where it started, in map pixels. */
  x: number; y: number;
  /** Steps it has been showing. */
  t: number;
}

/** How long a note shows, and how far it rises in that time. */
export const NOTE_STEPS = 60, NOTE_RISE = 18;

/** Start the notes a step's events call for. */
export function notesFromEvents(list: Note[], events: readonly GameEvent[]): void {
  for (const e of events) {
    // a step toward a request: its title and how far along it is, over the mage's head
    if (e.type === 'request-progress') list.push({ text: `${requestTitle(e.request)} ${e.done}/${e.of}`, icon: 'icon_pin', x: e.x, y: e.y - 56, t: 0 });
    if (e.type !== 'gathered' && e.type !== 'harvested' && e.type !== 'brew-collected' && e.type !== 'tree-felled') continue;
    const row = ITEMS.find(i => i.id === e.item);
    if (row) list.push({ text: `+${e.type === 'brew-collected' ? 1 : e.count} ${row.name}`, icon: row.icon, x: e.x, y: e.y - (e.type === 'brew-collected' ? 56 : 22), t: 0 });
  }
}

/** Age every note one step and drop the finished ones. */
export function stepNotes(list: Note[]): void {
  for (const n of list) n.t++;
  for (let i = list.length - 1; i >= 0; i--) if ((list[i]?.t ?? NOTE_STEPS) >= NOTE_STEPS) list.splice(i, 1);
}

const rise = (n: Note): number => Math.round(NOTE_RISE * Math.min(1, n.t / (NOTE_STEPS * 0.6)));

/** The icons, in map pixels (call inside the camera transform). */
export function drawNotes(c: Ctx, list: readonly Note[]): void {
  for (const n of list) icon(c, n.icon, n.x - 26, n.y - rise(n) - 9);
}

/** The words, in screen pixels: `cam` is the top-left corner of the screen in map pixels. */
export function drawNotesText(c: Ctx, list: readonly Note[], cam: { x: number; y: number }, at?: (x: number, y: number) => { x: number; y: number }): void {
  for (const n of list) {
    const p = at ? at(n.x - 13, n.y - rise(n)) : { x: n.x - 13 - cam.x, y: n.y - rise(n) - cam.y };
    label(c, n.text, Math.round(p.x), Math.round(p.y), { outline: true });
  }
}
