// The last mage's trail: spells she cast long ago that are still running (tables.ts, echoes.ts). The mage
// answers one by casting the same spell back at it, the same elements in the same shape: a lesson comes undone and is
// gone, her seal in the mine is mended and stays. A spell with only some of that right is answered with how close it
// came ('echo-struck'), so what he sees and hears can say warmer or colder. An answered one stays answered for good: it
// is kept with the story's finished beats, so no save changes shape.
import { echoDone, echoKey, echoOf } from './echoes';
import { ECHOES, LESSON_XP, type EchoRow } from './tables';
import { comboKey, spellRow } from '../../../game/data/spells';
import type { GameEvent } from '../../../game/events';
import { areaHere } from '../../../game/here';
import { grant } from '../../../game/progress';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';

/** How a cast compares with an old spell: which of its runes it has, whether the shape is right, and whether it is the same spell. */
export interface Match { runes: string[]; shape: boolean; whole: boolean }
export function matchOf(e: EchoRow, spell: string): Match {
  const cast = spellRow(spell), left = [...cast.runes], runes: string[] = [];
  for (const r of e.runes) { const i = left.indexOf(r); if (i >= 0) { left.splice(i, 1); runes.push(r); } }
  const shape = cast.shape.kind === e.shape;
  return { runes, shape, whole: shape && comboKey(cast.runes) === comboKey(e.runes) };
}

/** How many of her old spells he has answered, of how many. */
export const trailDone = (world: World): { done: number; of: number } => ({ done: ECHOES.filter(e => echoDone(world, e.id)).length, of: ECHOES.length });

/** One step: reads what the mage's own spells landed on, among what the step has reported so far. */
function stepTrail(world: World, events: GameEvent[]): void {
  const me = world.mage.id;
  let cast: string | null = null;
  const struck = new Map<string, string>();
  for (const e of events) {
    // a spray, a ring or a wall lands as it is cast; a bolt lands where it bursts
    if (e.type === 'spell-cast') cast = e.actor === me ? e.spell : null;
    else if (e.type === 'shot-burst') cast = e.spell;
    else if (e.type === 'effect-landed' && e.source === me && e.target.kind === 'prop' && cast !== null) struck.set(e.target.id, cast);
  }
  for (const [prop, spell] of struck) {
    const echo = echoOf(prop), at = areaHere(world).props.find(p => p.id === prop);
    if (!echo || !at || echoDone(world, echo.id)) continue;
    const m = matchOf(echo, spell);
    if (!m.whole) { events.push({ type: 'echo-struck', echo: echo.id, cast: spell, x: at.x, y: at.y }); continue; }
    world.story.done.push(echoKey(echo.id));
    events.push({ type: 'echo-answered', echo: echo.id, seal: !!echo.seal, x: at.x, y: at.y });
    grant(world, events, { xp: LESSON_XP });
  }
}

export const trailRules: FeatureRules = { step: stepTrail };
