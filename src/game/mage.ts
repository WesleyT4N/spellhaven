// The player's mage: an actor with mana and a cast. Pure rules, stepped with one Intent per step; drawing lives
// in src/scenes/play.ts.
import { dirOf, newActor, setState, type Actor } from './actors';
import { moveActor } from './area';
import { areaOf } from './areas';
import { STEP_HZ } from './clock';
import { spellRow } from './data/spells';
import type { GameEvent } from './events';
import type { Intent } from './intent';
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
/** Placeholder maximums. Nothing spends mana or hurts the mage yet. */
export const MAGE_HP = 100, MAGE_MANA = 100;

export function newMage(area: string): Mage {
  const { x, y } = areaOf(area).start;
  return { ...newActor({ id: 'mage', kind: 'mage', team: 'town', x, y, maxHp: MAGE_HP }), kind: 'mage', state: 'idle',
    area, mana: MAGE_MANA, maxMana: MAGE_MANA, casting: null, castSteps: 0 };
}

/**
 * Advance the mage one step. Emits 'cast-start' when a cast begins and 'cast-end' when it finishes (the spell
 * goes off as it finishes: spells.ts reads that event later in the same step).
 */
export function stepMage(world: World, intent: Intent, events: GameEvent[]): void {
  const m = world.mage;
  m.t++;
  if (m.state === 'cast') {
    // casting roots the mage until the cast ends (the design's cast-time risk)
    if (m.t < m.castSteps) return;
    events.push({ type: 'cast-end', actor: m.id, spell: m.casting! });
    m.state = 'idle'; m.t = 0; m.casting = null;
    return;
  }
  if (intent.cast) {
    const row = spellRow(world.spells.selected);
    m.state = 'cast'; m.t = 0; m.casting = row.id; m.castSteps = row.castSteps;
    events.push({ type: 'cast-start', actor: m.id, spell: row.id, x: m.x, y: m.y, steps: row.castSteps });
    return;
  }
  const dir = dirOf(intent.x, intent.y);
  if (!dir) { setState(m, 'idle'); return; }
  setState(m, 'walk');
  m.dir = dir;
  // diagonal steps cover the same ground per second as straight ones
  const len = Math.hypot(intent.x, intent.y);
  moveActor(areaHere(world), actorsHere(world), m, (intent.x / len) * WALK_SPEED / STEP_HZ, (intent.y / len) * WALK_SPEED / STEP_HZ);
}
