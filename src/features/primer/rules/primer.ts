// The casting lessons' own rules: the boulder cracking and breaking, and Old Fen's targets. The jobs are requests like any other
// (game/data/requests.ts) and their order the story's (game/data/story.ts, LESSONS); this file reads what spells land on.
//
// Any element does for the targets, for they are about the shape. The straw one goes down to a bolt and only shakes under
// anything else. The three dummies go down for good only if one spell lands on all three; hit one by one, each springs up again.
import { eventsOf, type GameEvent } from '../../../game/events';
import { BOULDER, BOULDER_BREAKS, TARGET_BOLT, TARGET_SPRAY } from '../../../game/data/requestProps';
import { spellRow } from '../../../game/data/spells';
import { stateHere } from '../../../game/here';
import { noteDeed } from '../../../game/requests';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { boulderHits, FOR_GOOD, practiceOut } from './reading';
import { targetProp } from './stands';
import { BOULDER_PROP, TARGETS, TOWN, UP_AFTER, type TargetRow } from './tables';

/** Is anybody standing where this target would spring up? */
function stoodOn(world: World, row: TargetRow): boolean {
  const s = targetProp(row, false).solid;
  return s !== undefined && [world.mage, ...stateHere(world).actors].some(a => a.hp > 0 && Math.abs(a.x - row.x) < s.halfW + a.feet.halfW && a.y + a.feet.halfD > row.y - s.up && a.y - a.feet.halfD < row.y + s.down);
}

function stepTargets(world: World, events: GameEvent[]): void {
  const down = world.primer.down, m = world.mage;
  if (m.area !== TOWN || !practiceOut(world)) return;
  const set = (i: number, n: number): void => { world.primer.down = world.primer.down.map((d, k) => (k === i ? n : d)); };
  down.forEach((d, i) => {
    const row = TARGETS[i];
    if (!row || d <= 0 || (d === 1 && stoodOn(world, row))) return;
    set(i, d - 1);
    if (d === 1) events.push({ type: 'target-up', x: row.x, y: row.y });
  });
  // what his spells landed on this step, and which of it was a bolt
  const hit = new Set<string>(), shot = new Set<string>();
  for (const e of eventsOf(events, 'effect-landed')) if (e.source === m.id && e.target.kind === 'prop') hit.add(e.target.id);
  for (const e of eventsOf(events, 'shot-burst')) if (e.target?.kind === 'prop' && spellRow(e.spell).shape.kind === 'bolt') shot.add(e.target.id);
  if (!hit.size) return;
  const row = TARGETS.filter(t => t.shape === 'spray'), all = row.every(t => hit.has(t.id));
  TARGETS.forEach((t, i) => {
    // (one that lies there about to spring up counts with the other two, but is not knocked over again)
    if (!hit.has(t.id) || down[i] === FOR_GOOD) return;
    if (down[i] && !(all && t.shape === 'spray')) return;
    if (t.shape === 'bolt' && !shot.has(t.id)) { events.push({ type: 'target-shaken', target: t.id, x: t.x, y: t.y }); return; }
    const good = t.shape === 'bolt' || all;
    set(i, good ? FOR_GOOD : UP_AFTER);
    events.push({ type: 'target-down', shape: t.shape, back: !good, x: t.x, y: t.y });
    if (good) noteDeed(world, t.shape === 'bolt' ? TARGET_BOLT : TARGET_SPRAY);
  });
}

/** A shape he has just learned is pointed out until he has cast it, or the day is over. */
function stepFresh(world: World, events: GameEvent[]): void {
  const p = world.primer;
  for (const e of eventsOf(events, 'shape-learned')) if (world.story.guided) p.fresh = { shape: e.shape, day: world.time.day };
  const f = p.fresh;
  if (f && (f.day !== world.time.day || eventsOf(events, 'spell-cast').some(e => e.actor === world.mage.id && spellRow(e.spell).shape.kind === f.shape))) p.fresh = null;
}

/** The boulder, once the request has counted what landed on it. */
function stepBoulder(world: World, events: GameEvent[]): void {
  if (!eventsOf(events, 'effect-landed').some(e => e.source === world.mage.id && e.effect.tag === 'earth' && e.target.kind === 'prop' && e.target.id === BOULDER)) return;
  const at = { x: BOULDER_PROP.x, y: BOULDER_PROP.y }, hits = boulderHits(world);
  events.push(hits === null ? { type: 'boulder-broken', ...at } : { type: 'boulder-cracked', hits, of: BOULDER_BREAKS, ...at });
}

export const primerRules: FeatureRules = {
  step(world, events) { stepTargets(world, events); stepFresh(world, events); },
  after(world, _intent, events) { stepBoulder(world, events); },
};
