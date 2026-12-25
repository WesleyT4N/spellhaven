// The camera of the cutscenes (overlays/cutscene.ts): where each looks, how close, from how high and from which side,
// line by line. A shot is asked for and the camera eases over to it (`Rig`), so a line read quickly never makes it jump,
// and while it holds one it keeps creeping closer. The world stage (worldStage.ts) turns what the rig gives into the stage's camera
// (`filmed` in playCamera.ts), blended with the view of ordinary play, which every cutscene starts and ends on.
//
// Looks only. The shots are Claude's picks.

/** A place on the map, in map pixels. */
export interface Spot { x: number; y: number }
/**
 * One way of looking: at a spot (it is shown in the middle of what the talk box leaves clear), so many times closer than in play, looking
 * down so many degrees from level (36 in play), swung so many degrees round the spot (0 in play; above 0 the camera is
 * to the east of it).
 */
export interface Shot extends Spot { zoom: number; pitch: number; turn: number }

/** About how many steps the camera takes to get most of the way to a new shot. */
const EASE = 62;
/** How much closer it creeps each step while it holds a shot, and for how many steps. */
const CREEP = 0.00028, CREEP_STEPS = 420;
/** How far up from the feet the middle of someone is. */
const CHEST = 16;

const FIELDS = ['x', 'y', 'zoom', 'pitch', 'turn'] as const;

/** The camera in a cutscene: always on its way to the last shot asked for, without a jerk. */
export class Rig {
  /** Where it is now. */
  readonly now: Shot;
  private to: Shot;
  private speed: Shot = { x: 0, y: 0, zoom: 0, pitch: 0, turn: 0 };
  private held = 0;

  constructor(first: Shot) { this.now = { ...first }; this.to = first; }

  aim(shot: Shot): void { if (shot !== this.to) { this.to = shot; this.held = 0; } }

  step(): void {
    const w = 4 / EASE, k = Math.exp(-w), creep = 1 + CREEP * Math.min(CREEP_STEPS, this.held++);
    for (const f of FIELDS) {
      // a spring with just enough drag not to swing past: how fast it goes changes smoothly too, whatever it is asked for
      const to = f === 'zoom' ? this.to.zoom * creep : this.to[f], off = this.now[f] - to, pull = this.speed[f] + w * off;
      this.now[f] = to + (off + pull) * k;
      this.speed[f] = (this.speed[f] - w * pull) * k;
    }
  }
}

const on = (at: Spot, zoom: number, pitch: number, turn: number): Shot => ({ x: at.x, y: at.y - CHEST, zoom, pitch, turn });
const between = (a: Spot, b: Spot, k = 0.5): Spot => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** A shot for each of `n` lines: the first and the last have their own, and the lines between take turns with the others. */
function perLine(n: number, first: Shot, middle: readonly Shot[], last: Shot): Shot[] {
  return Array.from({ length: n }, (_, i) => (i === 0 ? first : i === n - 1 ? last : middle[(i - 1) % middle.length] ?? first));
}

/** The scouts at the gate by day: close on the one in front, then back and round to the other side as they turn to run. */
export const scoutShots = (n: number, scout: Spot): Shot[] =>
  perLine(n, on(scout, 1.75, 27, -8), [on(scout, 1.9, 30, 4)], on({ x: scout.x + 24, y: scout.y }, 1.35, 32, 8));

/** The raid gathering at dusk: low along the line of them, up to the boss behind, close on it from the other side, and last from high over the gate. */
export const duskShots = (n: number, gate: Spot, boss: Spot): Shot[] =>
  perLine(n, on(between(gate, boss, 0.35), 1.2, 28, -9), [on(boss, 1.7, 25, 7), on(boss, 1.95, 29, -5)], on(between(gate, boss, 0.6), 1.05, 45, 3));

/** Someone who is only a memory, talking to the mage: the two of them, then her from one side and the other, then both again from further off. For someone `tall` pixels taller than a person each looks that much further up. */
export const memoryShots = (n: number, her: Spot, mage: Spot, tall = 0): Shot[] => {
  const up = { x: her.x, y: her.y - tall };
  return perLine(n, on(between(up, mage), 1.4, 30, -8), [on(up, 1.9, 27, 6), on(between(up, mage, 0.2), 1.7, 31, -6)], on(between(up, mage), 1.2, 40, 5));
};

/** A new game: the mage on the road, close and low; along the road ahead of him; then the whole town from high up. */
export const arrivalShots = (n: number, mage: Spot, town: Spot): Shot[] =>
  perLine(n, on({ x: mage.x, y: mage.y - 18 }, 1.55, 27, -8), [on(between(mage, town, 0.3), 1.35, 31, 6)], on(town, 0.82, 42, -3));

/** A room, a thing in it for each line after the first; the first takes in the room round the mage. */
export const roomShots = (n: number, mage: Spot, things: readonly Spot[]): Shot[] =>
  Array.from({ length: n }, (_, i) => { const at = i > 0 ? things[(i - 1) % things.length] : undefined, side = i % 2 ? 1 : -1; return at ? on(at, 1.45, 32, 3 * side) : on(mage, 1.12, 33, 3 * side); });
