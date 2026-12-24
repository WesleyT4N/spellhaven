// An area as it stands now is worked out from its map and a little of the World's state: which homes are built, how far
// the sea is in, what has burned away. The rules and the drawing ask for the mage's area many times a step, and what
// they keep about one (its walls, the picture of its ground) goes by which Area it is, so two things have to hold: the
// same state gives the very same Area, and asking again while nothing has changed costs next to nothing. This is the one
// place that sees to both. Whoever changes an area (here.ts, areas/sea.ts, a feature's `areaIn` or `stands`) has an
// AreaVariants of its own, tells it all that its answer hangs on, and makes an Area only when there is none for that yet:
//
//   const towns = new AreaVariants();
//   towns.on(town).by(level).by(pool);
//   return towns.known() ?? towns.keep(townNow(level, pool));
import type { Area } from './area';

type Part = string | number | boolean | null | undefined;

export class AreaVariants {
  private made = new WeakMap<Area, Map<string, Area>>();
  /** What was asked about last, or is being asked about now: the area, the parts of its state, and the answer while it is still good for them. */
  private base: Area | null = null;
  private parts: Part[] = [];
  private n = 0;
  private answer: Area | null = null;
  private key = '';

  /** `most` is how many to keep for one area: with more than that they are all let go, for a state that seldom comes back. */
  constructor(private most = Infinity) {}

  /** Ask about this area. Then `by` for each part of the state, always in the same order. */
  on(base: Area): this {
    if (base !== this.base) { this.base = base; this.answer = null; }
    this.n = 0;
    return this;
  }
  /** One part of the state that the answer hangs on. */
  by(part: Part): this {
    if (this.n >= this.parts.length || this.parts[this.n] !== part) { this.parts[this.n] = part; this.answer = null; }
    this.n++;
    return this;
  }
  /** The Area made for this state before, or null. */
  known(): Area | null {
    if (this.n !== this.parts.length) { this.parts.length = this.n; this.answer = null; }
    if (this.answer || !this.base) return this.answer;
    this.key = this.parts.join(' ');
    return this.answer = this.made.get(this.base)?.get(this.key) ?? null;
  }
  /** Keep the Area made for the state just asked about, and give it back. */
  keep(area: Area): Area {
    if (!this.base) return area;
    let byKey = this.made.get(this.base);
    if (!byKey) { byKey = new Map(); this.made.set(this.base, byKey); }
    if (byKey.size > this.most) byKey.clear();
    byKey.set(this.key, area);
    return this.answer = area;
  }
}
