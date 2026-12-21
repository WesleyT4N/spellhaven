// The old spells the last mage left running, as lessons for whoever came to the tower after her (../trail.ts): what
// each is made of, where it stands and what it is drawn as. The mage undoes one by casting the same spell back at it:
// the same elements, in the same shape. There is one for each element and one for each shape, and the first two need
// only the shapes a new game knows. Decided (Wes, 2026-12-21): she died old and at peace, and the monsters come from
// below the mine, where she kept something old shut in. So the last of them is no lesson but her seal over a crack in
// the mine, fading since she died: casting it again mends it and it stays. The places, the
// spells and what each is worth are Claude's placeholders.
import { must } from '../../must';
import { comboKey, spellRow, type ShapeId } from './spells';

/** Something of an old spell that stands on the ground: a pillar of a wall, or a point of a ring. */
export interface EchoPart { dx: number; dy: number }

export interface EchoRow {
  id: string;
  /**
   * The area it stands in, and the middle of it in tiles. In the mine, whose floors are laid out afresh on every
   * visit, it stands on one `floor`, and the tiles count from where the mage comes in.
   */
  area: string;
  floor?: number;
  tx: number; ty: number;
  /** What she cast: its runes, in any order, and its shape. */
  runes: readonly string[];
  shape: ShapeId;
  /** It is a seal: the same spell mends it, and it goes on standing. Any other old spell is undone by it and gone. */
  seal?: boolean;
  /** Where its parts stand, in pixels from its middle. */
  parts: readonly EchoPart[];
  /** The ground it blocks and a spell must reach, about its middle. */
  box: { halfW: number; up: number; down: number };
}

/** `n` points across `len` pixels, east to west. */
const row = (n: number, len: number): EchoPart[] => Array.from({ length: n }, (_, i) => ({ dx: Math.round(-len / 2 + (len * i) / (n - 1)), dy: 0 }));
/** `n` points round a circle, flattened as the ground is seen. */
const circle = (n: number, r: number): EchoPart[] =>
  Array.from({ length: n }, (_, i) => ({ dx: Math.round(Math.cos((i / n) * Math.PI * 2) * r), dy: Math.round(Math.sin((i / n) * Math.PI * 2) * r * 0.7) }));
/** A fan opening to the east, as a spray does: one point, then two, then three. */
const fan = (step: number): EchoPart[] => [1, 2, 3].flatMap(n => Array.from({ length: n }, (_, i) => ({ dx: (n - 2) * step, dy: Math.round((i - (n - 1) / 2) * step * 0.8) })));

/** What undoing one is worth. A placeholder. */
export const LESSON_XP = 40;

export const ECHOES: readonly EchoRow[] = [
  // in front of the tower, by its pond: a ball of fire hanging in the air, as if it had only just left her staff
  { id: 'old-fire', area: 'hill', tx: 14, ty: 14.8, runes: ['fire'], shape: 'bolt', parts: [{ dx: 0, dy: 0 }], box: { halfW: 9, up: 7, down: 5 } },
  // at the end of the forest's footpath, by the pond: a gust that never blew itself out
  { id: 'old-wind', area: 'forest', tx: 18.6, ty: 2.7, runes: ['wind'], shape: 'spray', parts: fan(18), box: { halfW: 24, up: 18, down: 18 } },
  // out on the beach's flats: a wall on dry sand in the morning, standing in the sea by evening
  { id: 'old-wall', area: 'beach', tx: 16.5, ty: 19.4, runes: ['earth'], shape: 'wall', parts: row(9, 80), box: { halfW: 44, up: 8, down: 6 } },
  // where the lift first stops in the mine: a ring of water still rising and falling round a crack in the ground
  { id: 'old-seal', area: 'mine', floor: 5, tx: 2, ty: -2, runes: ['water'], shape: 'ring', seal: true, parts: circle(8, 24), box: { halfW: 26, up: 18, down: 18 } },
];

export const echoRow = (id: string): EchoRow => must(ECHOES.find(e => e.id === id), `the old spell ${id}`);

/** How a cast compares with an old spell: which of its runes it has, whether the shape is right, and whether it is the same spell. */
export interface Match { runes: string[]; shape: boolean; whole: boolean }
export function matchOf(e: EchoRow, spell: string): Match {
  const cast = spellRow(spell), left = [...cast.runes], runes: string[] = [];
  for (const r of e.runes) { const i = left.indexOf(r); if (i >= 0) { left.splice(i, 1); runes.push(r); } }
  const shape = cast.shape.kind === e.shape;
  return { runes, shape, whole: shape && comboKey(cast.runes) === comboKey(e.runes) };
}
