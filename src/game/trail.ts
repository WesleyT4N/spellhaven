// The last mage's trail: spells she cast long ago that are still running (data/trail.ts, areas/echoes.ts). The mage
// answers one by casting the same spell back at it, the same elements in the same shape: a lesson comes undone and is
// gone, her seal in the mine is mended and stays. A spell with only some of that right is answered with how close it
// came ('echo-struck'), so what he sees and hears can say warmer or colder. An answered one stays answered for good: it
// is kept with the story's finished beats, so no save changes shape.
import { echoDone, echoKey, echoOf } from './areas/echoes';
import { ECHOES, LESSON_XP, matchOf } from './data/trail';
import type { GameEvent } from './events';
import { areaHere } from './here';
import { grant } from './progress';
import type { World } from './world';

/** How many of her old spells he has answered, of how many. */
export const trailDone = (world: World): { done: number; of: number } => ({ done: ECHOES.filter(e => echoDone(world, e.id)).length, of: ECHOES.length });

/** Called once per step by stepWorld, right after the spells: reads what the mage's own spells landed on this step. */
export function stepTrail(world: World, events: GameEvent[]): void {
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
