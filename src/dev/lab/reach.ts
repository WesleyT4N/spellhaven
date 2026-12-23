// The numbers behind how far a spell reaches and how wide it lands, for the Spell reach panel of the test ground.
// They live in the spell table (game/data/spells.ts), where several spells can share one reach: Sprinkle, Sprout and
// every other one-rune Spray use the same. A change is made to the very object the rules read, so it is felt at the
// next cast, on the test ground and in the game under the lab alike, until the page is loaded again. `text` is what
// changed, in words, to send to whoever puts the numbers in the table. Pure: it runs in Node (tests/reach.ts).
import { everySpell, spellRow, SHAPES, type Shape, type ShapeId } from '../../game/data/spells';
import { keysOf } from '../../guards';

export type ReachField = 'range' | 'speed' | 'dist' | 'radius' | 'len';
/** One number of a shape that can be changed: what the panel calls it, and how far and how finely it moves. In map pixels (a tile is 32). */
export interface Knob { field: ReachField; name: string; min: number; max: number; step: number }

const KNOBS: Record<ShapeId, readonly Knob[]> = {
  bolt: [{ field: 'range', name: 'Range', min: 32, max: 400, step: 8 }, { field: 'speed', name: 'Speed', min: 60, max: 480, step: 10 }],
  spray: [{ field: 'dist', name: 'Distance', min: 0, max: 160, step: 4 }, { field: 'radius', name: 'Area', min: 8, max: 160, step: 4 }],
  ring: [{ field: 'radius', name: 'Area', min: 8, max: 200, step: 4 }],
  wall: [{ field: 'dist', name: 'Distance', min: 12, max: 120, step: 4 }, { field: 'len', name: 'Length', min: 20, max: 280, step: 10 }],
};
const SIZES = { one: 'one rune', twice: 'the same rune twice', two: 'two runes' } as const;

const read = (shape: Shape, field: ReachField): number => {
  const v: unknown = Object.entries(shape).find(([k]) => k === field)?.[1];
  if (typeof v !== 'number') throw new Error(`a ${shape.kind} has no ${field}`);
  return v;
};

/** One reach of the spell table: the object itself, a copy of it as it was, and the spells that use it. */
interface Reach { shape: Shape; was: Shape; label: string; spells: string[] }

export class SpellReach {
  /** Change every spell of the picked one's shape by the same share, or only the ones that use its numbers. */
  every = false;
  private readonly all: Reach[] = [];

  constructor() {
    for (const spell of everySpell()) {
      const known = this.all.find(r => r.shape === spell.shape);
      if (known) { known.spells.push(spell.name); continue; }
      const row = SHAPES.find(s => s.id === spell.shape.kind), size = row && keysOf(SIZES).find(k => row.reach[k] === spell.shape);
      this.all.push({ shape: spell.shape, was: { ...spell.shape }, label: row && size ? `${row.name}, ${SIZES[size]}` : spell.name, spells: [spell.name] });
    }
  }

  private of(spell: string): Reach {
    const shape = spellRow(spell).shape, reach = this.all.find(r => r.shape === shape);
    if (!reach) throw new Error(`"${spell}" is not in the spell table`);
    return reach;
  }
  /** The numbers a spell has to change, as they are now and as the table has them. */
  knobs(spell: string): Array<Knob & { value: number; was: number }> {
    const r = this.of(spell);
    return KNOBS[r.shape.kind].map(k => ({ ...k, value: read(r.shape, k.field), was: read(r.was, k.field) }));
  }
  /** The spells that share this one's numbers, itself among them. */
  sharing(spell: string): readonly string[] { return this.of(spell).spells; }

  /** Change one number of a spell's reach. It is kept to the knob's range and steps. */
  set(spell: string, field: ReachField, value: number): void {
    const r = this.of(spell), knob = KNOBS[r.shape.kind].find(k => k.field === field);
    if (!knob) throw new Error(`a ${r.shape.kind} has no ${field}`);
    const keep = (v: number): number => Math.max(knob.min, Math.min(knob.max, Math.round(v / knob.step) * knob.step));
    const to = keep(value), share = to / read(r.was, field);
    if (this.every) for (const o of this.all) if (o.shape.kind === r.shape.kind) Object.assign(o.shape, { [field]: keep(read(o.was, field) * share) });
    Object.assign(r.shape, { [field]: to });
  }
  /** Put every number back as the table has it. */
  undo(): void { for (const r of this.all) Object.assign(r.shape, r.was); }

  /** Every change, a line for each reach: "Spray, one rune: Distance 60 (was 48), Area 52 (was 40)". */
  text(): string {
    return this.all.flatMap(r => {
      const parts = KNOBS[r.shape.kind].filter(k => read(r.shape, k.field) !== read(r.was, k.field)).map(k => `${k.name} ${read(r.shape, k.field)} (was ${read(r.was, k.field)})`);
      return parts.length ? [`${r.label}: ${parts.join(', ')}`] : [];
    }).join('\n');
  }
}
