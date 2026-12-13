// The player's mage: an actor with mana and a cast. Pure rules, stepped with one Intent per step; drawing lives
// in src/scenes/play.ts.
import { dirOf, newActor, setState, type Actor } from './actors';
import { moveActor } from './area';
import { areaOf } from './areas';
import { STEP_HZ } from './clock';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { beginCast } from './runes';
import { actorsHere, areaHere, type World } from './world';

export interface Mage extends Actor {
  kind: 'mage';
  state: 'idle' | 'walk' | 'cast';
  /** The id of the area he is in. */
  area: string;
  mana: number; maxMana: number;
  /** The spell being cast and how many steps its cast takes; null when not casting. */
  casting: string | null;
  castSteps: number;
}

/** Walking speed in map pixels per second. Placeholder until movement is tuned. */
export const WALK_SPEED = 96;
/** How fast he walks while casting, as a share of his walking speed (decided: slowly; placeholder: how slowly). */
export const CAST_WALK = 0.4;
/** Placeholder maximums. Spells spend mana (runes.ts); nothing hurts the mage yet. */
export const MAGE_HP = 100, MAGE_MANA = 100;

export function newMage(area: string): Mage {
  const { x, y } = areaOf(area).start;
  return { ...newActor({ id: 'mage', kind: 'mage', team: 'town', x, y, maxHp: MAGE_HP }), kind: 'mage', state: 'idle',
    area, mana: MAGE_MANA, maxMana: MAGE_MANA, casting: null, castSteps: 0 };
}

/**
 * Advance the mage one step. Emits 'cast-start' when a cast begins and 'cast-end' when it finishes (the spell
 * goes off as it finishes: spells.ts reads that event later in the same step). A spell is aimed by facing: the
 * way he faces when cast is pressed is the way it goes, and he cannot turn until it has gone off.
 */
export function stepMage(world: World, intent: Intent, events: GameEvent[]): void {
  const m = world.mage;
  m.t++;
  let speed = WALK_SPEED;
  if (m.state === 'cast') {
    if (m.t >= m.castSteps) {
      events.push({ type: 'cast-end', actor: m.id, spell: m.casting! });
      m.state = 'idle'; m.t = 0; m.casting = null;
      return;
    }
    // casting slows him to a shuffle (the design's cast-time risk); he keeps facing the way he aimed
    speed *= CAST_WALK;
  } else if (intent.cast) {
    const row = beginCast(world, events);
    if (row) {
      m.state = 'cast'; m.t = 0; m.casting = row.id; m.castSteps = row.castSteps;
      events.push({ type: 'cast-start', actor: m.id, spell: row.id, x: m.x, y: m.y, steps: row.castSteps });
      return;
    }
  }
  const dir = dirOf(intent.x, intent.y);
  if (m.state !== 'cast') {
    if (!dir) { setState(m, 'idle'); return; }
    setState(m, 'walk');
    m.dir = dir;
  }
  if (!dir) return;
  // diagonal steps cover the same ground per second as straight ones
  const len = Math.hypot(intent.x, intent.y);
  moveActor(areaHere(world), actorsHere(world), m, (intent.x / len) * speed / STEP_HZ, (intent.y / len) * speed / STEP_HZ);
}
