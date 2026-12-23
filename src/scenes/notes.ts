// Pickup notes: the small "+2 Herb" that floats up over the mage as what he picked up goes into his bag. Looks
// only: the play scene owns the list, and it is not part of the World or saved.
import type { Ctx } from '../engine/gfx';
import { ITEMS } from '../game/data/items';
import type { GameEvent } from '../game/events';
import { mageScale } from './characterView';
import { requestTitle } from './requestView';
import { assetImage } from '../engine/assets';
import { iconCentred, kitSprite, label, uiFont } from './ui';

export interface Note {
  text: string;
  /** UI kit sprite drawn to the left of the words, at the size the bag shows it. */
  icon: string;
  /** Where it started, in map pixels. */
  x: number; y: number;
  /** Steps it has been showing. */
  t: number;
  /** For a pickup: the item and how many so far. Pieces of the same item caught in quick succession add up on one note. */
  item?: string;
  count?: number;
}

/** How long a note shows, and how far it rises in that time. */
export const NOTE_STEPS = 60, NOTE_RISE = 18;
/** A piece caught while a note for its item is younger than this adds to that note instead of starting another. */
export const NOTE_MERGE = 40;
/** How far over the mage's feet a pickup note starts, and how much higher each note of another item caught meanwhile starts, so they stack instead of overlapping. */
const OVER_HEAD = 56, NOTE_LINE = 26;

/** Start the notes a step's events call for. */
export function notesFromEvents(list: Note[], events: readonly GameEvent[]): void {
  for (const e of events) {
    // a step toward a request: its title and how far along it is, over the mage's head
    if (e.type === 'request-progress') list.push({ text: `${requestTitle(e.request)} ${e.done}/${e.of}`, icon: 'icon_pin', x: e.x, y: e.y - 56, t: 0 });
    if (e.type === 'drop-collected') {
      const row = ITEMS.find(i => i.id === e.item);
      if (!row) continue;
      const prior = list.find(n => n.item === e.item && n.t < NOTE_MERGE);
      const count = (prior?.count ?? 0) + e.count, text = `+${count} ${row.name}`;
      if (prior) { prior.count = count; prior.text = text; prior.t = Math.min(prior.t, 8); }
      else {
        const stacked = list.filter(n => n.item !== undefined && n.t < NOTE_MERGE).length;
        list.push({ text, icon: row.icon, x: e.x, y: e.y - Math.round(OVER_HEAD * mageScale()) - stacked * NOTE_LINE, t: 0, item: e.item, count });
      }
      continue;
    }
    if (e.type !== 'brew-collected') continue;
    const row = ITEMS.find(i => i.id === e.item);
    if (row) list.push({ text: `+1 ${row.name}`, icon: row.icon, x: e.x, y: e.y - Math.round(OVER_HEAD * mageScale()), t: 0 });
  }
}

/** Age every note one step and drop the finished ones. */
export function stepNotes(list: Note[]): void {
  for (const n of list) n.t++;
  for (let i = list.length - 1; i >= 0; i--) if ((list[i]?.t ?? NOTE_STEPS) >= NOTE_STEPS) list.splice(i, 1);
}

const rise = (n: Note): number => Math.round(NOTE_RISE * Math.min(1, n.t / (NOTE_STEPS * 0.6)));

/** A note's icon is drawn this many times its size (the kit's item icons are about 9 pixels across; the hotbar shows them twice that), and this far from its words, in screen pixels. */
const ICON_SCALE = 3, ICON_GAP = 3;

/**
 * Each note in screen pixels, centred over where it started: the item's icon three times its size, then the
 * words. `cam` is the top-left corner of the screen in map pixels; `at` puts a map point on the screen when the HD
 * stage draws the world.
 */
export function drawNotesText(c: Ctx, list: readonly Note[], cam: { x: number; y: number }, at?: (x: number, y: number, by?: number) => { x: number; y: number }): void {
  c.font = uiFont(16);
  for (const n of list) {
    const p = at ? at(n.x, n.y - rise(n), n.y) : { x: n.x - cam.x, y: n.y - rise(n) - cam.y };
    const img = assetImage(kitSprite(n.icon)), iw = img ? img.width * ICON_SCALE : 0;
    const left = Math.round(p.x - (iw + ICON_GAP + c.measureText(n.text).width) / 2), y = Math.round(p.y);
    if (img) iconCentred(c, n.icon, left + iw / 2, y - 5, ICON_SCALE);
    label(c, n.text, left + iw + ICON_GAP, y, { outline: true });
  }
}
