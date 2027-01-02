// What the stage made for the last few areas, kept so that coming back into one makes nothing (stageRise.ts, stageGround.ts).

/** How many areas' things are kept: the town, the tower's hill, the forest and the beach. */
const MOST = 4;

/** The things made for the last few keys asked for. One not asked for while `MOST` others were is dropped. */
export class Kept<T> {
  private readonly had = new Map<object, T>();
  /** `drop` is handed each thing that is kept no longer. */
  constructor(private readonly drop: (t: T) => void) {}

  /** What was made for this key, or what `make` makes now. */
  of(key: object, make: () => T): T {
    const known = this.had.get(key), t = known !== undefined ? known : make();
    // the map keeps the order things were put in it: this one goes last, and the first is the one not asked for longest
    this.had.delete(key); this.had.set(key, t);
    for (const [old, it] of this.had) { if (this.had.size <= MOST) break; this.had.delete(old); this.drop(it); }
    return t;
  }
}
