// Moments: the game being played, frozen by the playtester and kept under a name, so a moment can be tried again
// and again, moved to another page, or handed to whoever is fixing a bug. Unlike a snapshot (snapshots.ts), a
// moment is a stored save: it is read back through loadSave, which brings an older one up to the current rules
// or refuses it. This file is the pure part and runs in Node: a moment's name, the list a page keeps, and the
// code a moment travels as. The page's side (the text box, the menu) is momentBox.ts and devMenus.ts.
import { clockText } from '../game/calendar';
import { loadSave, saveText } from '../game/save';
import type { World } from '../game/world';
import { isList, isRecord } from '../guards';

export interface Moment {
  /** What the menu calls it: `Day 3 2:10 PM forest`. */
  name: string;
  /** The World at that moment, as save text (game/save.ts). */
  save: string;
}

/** The most moments a page keeps: a newer one pushes the oldest out. */
export const MOMENTS_KEPT = 6;

/** A moment of this World, named for its day, hour and area. */
export const momentOf = (world: World): Moment => ({ name: `Day ${world.time.day} ${clockText(world.time.minutes, 10)} ${world.mage.area}`, save: saveText(world) });

/** The list with a moment added at its head, the oldest dropped past MOMENTS_KEPT. */
export const withMoment = (list: Moment[], moment: Moment): Moment[] => [moment, ...list].slice(0, MOMENTS_KEPT);

/** The kept list as the text a page stores, and back. Text that is not such a list gives an empty one. */
export const momentsText = (list: Moment[]): string => JSON.stringify(list);
export function momentsFrom(text: string | null): Moment[] {
  if (text === null) return [];
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  if (!isList(data)) return [];
  const list: Moment[] = [];
  for (const m of data) if (isRecord(m) && typeof m.name === 'string' && typeof m.save === 'string') list.push({ name: m.name, save: m.save });
  return list.slice(0, MOMENTS_KEPT);
}

/** What a moment's code starts with: the game, and the code's own version. */
const MARK = 'SPELLHAVEN-MOMENT-1:';

async function squeeze(text: string, way: 'pack' | 'unpack'): Promise<Uint8Array> {
  const bytes = way === 'pack' ? new TextEncoder().encode(text) : Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(way === 'pack' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A moment as one line of text that can be copied, pasted and sent: its name and save, packed small. */
export async function momentCode(moment: Moment): Promise<string> {
  const packed = await squeeze(JSON.stringify(moment), 'pack');
  let binary = '';
  for (const b of packed) binary += String.fromCharCode(b);
  return MARK + btoa(binary);
}

/**
 * The moment a code holds, or null: for text that is not a code, a damaged one, or a save this build cannot
 * read (loadSave refuses a newer build's, and an older one with no way up). Space around and inside it is ignored.
 */
export async function momentFromCode(code: string): Promise<Moment | null> {
  const text = code.replace(/\s+/g, '');
  if (!text.startsWith(MARK)) return null;
  try {
    const data: unknown = JSON.parse(new TextDecoder().decode(await squeeze(text.slice(MARK.length), 'unpack')));
    if (!isRecord(data) || typeof data.name !== 'string' || typeof data.save !== 'string') return null;
    return loadSave(data.save) ? { name: data.name, save: data.save } : null;
  } catch { return null; }
}
