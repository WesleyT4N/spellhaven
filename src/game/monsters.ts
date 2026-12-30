// Monsters. Stream E (monsters and hit feel) owns this file. A monster is an actor with a small state machine:
//
//   idle -> notice -> approach -> windup -> strike -> recover -> approach ...
//                                   \-> stagger (a hard enough hit breaks the wind-up) -> approach
//
// The wind-up is the warning: the monster stops, and where its hit will land is fixed when the wind-up starts, so
// the mage can step out of it or risk finishing a cast. Three behaviors make the monsters (data/monsters.ts):
// the chaser lunges, the spitter lobs a glob at a spot, the brute slams the ground in front of it. Every hit goes
// through landEffect, the same as a spell. A monster with a shell (the beach's crab) is a chaser that cannot be hurt
// until its wind-up starts: effects.ts (`shelled`) turns hits away while it is tucked in. What a monster is thinking (its Brain) is kept beside the actor, by id.
//
// Two more behaviors come with the raids on the town. The mender (the Balm Toad) keeps back like a spitter, and its
// strike hurts nobody: it gives HP back to the monsters round it. A boss (the Briar Mother, the Slag Golem) has
// several attacks, its `moves`, and makes them in turn: each time it is free to attack it picks the next one, and
// until that attack is over the move's numbers stand in for its row's (`attackOf`). A boss's caller move brings
// other monsters to its side. A flier (the Dusk Moth) passes over raised barriers unless it is Wet, and a monster
// with `siege` breaks walls and the inn's door faster.
//
// The parts live in monsters/: state.ts (what is saved, the shared numbers, setting monsters down and taking them away),
// walking.ts (getting about, and who is in reach), strikes.ts (what an attack does) and thinking.ts (the state machine, and
// how a boss picks its moves). This file is the step that ties them together, and what everything else imports from.
import { alive, setState, type Actor } from './actors';
import { moveActor } from './area';
import { monsterRow } from './data/monsters';
import { spill } from './drops';
import type { GameEvent } from './events';
import { actorsHere, areaHere, stateHere } from './here';
import { noteHits } from './hitFeel';
import { MONSTER, newBrain, returnMonsters } from './monsters/state';
import { stepSpits } from './monsters/strikes';
import { startle, think } from './monsters/thinking';
import { inWay, underShield } from './monsters/walking';
import { rand } from './rng';
import { stateOf } from './states';
import type { World } from './world';
import { missing } from '../must';

export { MONSTER, MONSTER_FEET, newMonsters, placeMonsters, removeMonsters, spawnMonster, spitAt, type Brain, type MonstersState, type MonsterState, type Spit } from './monsters/state';
export { flying } from './monsters/walking';

/** Is whoever hurt a monster somebody it can go after? (Nobody can be got at under the shield over the inn.) */
const canGetAt = (world: World, a: Actor, id: string): boolean => actorsHere(world).some(o => o.id === id && alive(o) && o.team !== a.team && !underShield(world, a, o));

/** Called once per step by stepWorld, after the mage and his spells: monsters think and move, globs fly, hits are read. */
export function stepMonsters(world: World, events: GameEvent[]): void {
  if (events.some(e => e.type === 'day-started')) returnMonsters(world);
  const s = world.monsters, here = stateHere(world), area = world.mage.area;
  const monsters = here.actors.filter(a => a.kind === 'monster');
  // forget the brains of monsters that are gone, and globs left behind in another area
  const ids = new Set(monsters.map(a => a.id));
  for (const [id, brain] of Object.entries(s.brains)) if (brain.area === area && !ids.has(id)) delete s.brains[id];
  if (s.spits.some(p => p.area !== area)) s.spits = s.spits.filter(p => p.area === area);

  for (const a of monsters) {
    if (!alive(a) || monsterRow(a.row).own) continue; // (a feature steps its own foes: FeatureRules.foes)
    const b = s.brains[a.id] ??= newBrain(area, a.x, a.y);
    // Baked: stuck fast, its pose held, until the crust cracks off (states.ts)
    const baked = stateOf(world, a.id) === 'baked';
    if (!baked) a.t++;
    if (b.slow) b.slow--;
    if (b.blind) b.blind--;
    if (b.kx || b.ky) {
      moveActor(areaHere(world), inWay(world, a), a, b.kx, b.ky);
      b.kx *= MONSTER.shoveKeep; b.ky *= MONSTER.shoveKeep;
      if (Math.hypot(b.kx, b.ky) < 0.05) { b.kx = 0; b.ky = 0; }
    }
    if (!s.calm && !baked) think(world, events, a, b, monsterRow(a.row));
  }
  stepSpits(world, events);

  const hits = noteHits(world, events, id => ids.has(id) && !monsters.some(o => o.id !== id && alive(o)));
  for (const h of hits) {
    const a = monsters.find(o => o.id === h.actor);
    if (!a) continue;
    const row = monsterRow(a.row);
    if (h.died) {
      for (const d of row.drops) if (rand(world.rng) < d.chance) spill(world, events, d.item, d.count ?? 1, a.x, a.y);
      continue;
    }
    if (row.own) continue;
    const b = s.brains[a.id] ?? missing(`the brain of ${a.id}`);
    b.kx = h.dx * MONSTER.shove[h.tier] * row.shove; b.ky = h.dy * MONSTER.shove[h.tier] * row.shove;
    // being hit from out of sight still tells it who did it
    if (!b.target && canGetAt(world, a, h.source)) {
      b.target = h.source;
      startle(events, a);
    }
    if (h.tier >= row.poise && !h.dot) { setState(a, 'stagger'); delete b.move; }
  }
  // a hit that bounced off a shell hurt nothing, but it still tells the monster who threw it
  for (const e of events) {
    if (e.type !== 'hit-blocked') continue;
    const a = monsters.find(o => o.id === e.actor), b = a && s.brains[a.id];
    if (!a || !b || b.target || monsterRow(a.row).own || s.calm || !canGetAt(world, a, e.source)) continue;
    b.target = e.source;
    startle(events, a);
  }
}
