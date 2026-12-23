// Mud moats: an earth spell that comes down on a frost ward's ground churns its wet ground into mud for a while,
// and every monster of the wild that walks into the mud there is made Muddy (half speed; fire on it then Bakes it
// stuck). It is the design's "spells react with wards". The mud is kept on the ward itself (`Placed.mud`), goes
// with it when it is spent or taken back, and dries on its own. Every number is a placeholder.
import { alive } from '../actors';
import { STEP_HZ } from '../clock';
import { spellRow } from '../data/spells';
import { wardRow } from '../data/wards';
import { eventsOf, type GameEvent } from '../events';
import { actorsHere, findActor } from '../here';
import { mire } from '../states';
import type { World } from '../world';
import { areaOfPlaced, type Placed } from './state';

export const MOAT = {
  /** How long the mud lasts once churned, in steps (20 s); more earth on it tops it up, to at most `longest` times that. */
  steps: 20 * STEP_HZ, longest: 2,
  /** How far from the ward's middle the mud reaches, in pixels: its 2 by 2 tiles and about a tile round them. */
  reach: 56,
  /** How close to the ward's middle an earth spell must come down: its patch reaching the ward's own ground (a 2 by 2 tile square) or just short of it. */
  ground: 40,
  /** Steps between two times the mud takes hold of the monsters in it. */
  every: STEP_HZ,
} as const;

/** A defense whose ground can be churned to mud: the frost ward, whose crystals keep the ground round them wet. */
export const muddies = (p: Placed): boolean => wardRow(p.ward)?.kind === 'ward';
/** The mud a ward has now: steps left, 0 for none. */
export const mudOf = (p: Placed): number => p.mud ?? 0;

/** A spell that churns a ward's ground: one with an earth effect that reacts (Magma's earth does not). */
const churns = (spell: string): boolean => spellRow(spell).effects.some(e => e.tag === 'earth' && e.react !== false);

/** Called by stepDefense after this step's spells have gone off: new mud where earth came down, the mud taking hold, drying. */
export function stepMoats(world: World, events: GameEvent[]): void {
  const placed = world.defense.placed.filter(muddies);
  if (!placed.length) return;
  const here = (p: Placed): boolean => areaOfPlaced(p) === world.mage.area;
  churn(world, events, placed.filter(here));
  for (const p of placed) {
    const mud = mudOf(p);
    if (mud <= 0) continue;
    p.mud = mud - 1;
    if (here(p) && mud % MOAT.every === 0) {
      for (const a of actorsHere(world)) {
        if (a.kind === 'monster' && a.team === 'wild' && alive(a) && Math.hypot(a.x - p.x, a.y - p.y) <= MOAT.reach) mire(world, events, { id: p.id, team: 'town' }, a);
      }
    }
    if (p.mud <= 0) { delete p.mud; events.push({ type: 'moat-dried', id: p.id, x: p.x, y: p.y }); }
  }
}

/** Earth spells of the mage's side that came down on a ward's ground this step: a spray's, ring's or wall's patch, or a bolt bursting there. */
function churn(world: World, events: GameEvent[], placed: readonly Placed[]): void {
  const spots: Array<{ x: number; y: number; radius: number }> = [];
  for (const e of eventsOf(events, 'spell-cast')) {
    if (e.at && churns(e.spell) && findActor(world, e.actor)?.team === 'town') spots.push(e.at);
  }
  for (const e of eventsOf(events, 'shot-burst')) if (churns(e.spell)) spots.push({ x: e.x, y: e.y, radius: 0 });
  if (!spots.length) return;
  for (const p of placed) {
    if (!spots.some(s => Math.hypot(s.x - p.x, s.y - p.y) <= s.radius + MOAT.ground)) continue;
    const had = mudOf(p);
    p.mud = Math.min(had + MOAT.steps, MOAT.steps * MOAT.longest);
    events.push({ type: 'moat-made', id: p.id, x: p.x, y: p.y, longer: had > 0 });
  }
}
