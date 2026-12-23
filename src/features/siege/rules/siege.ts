// The night the mage queen attacks. While he is in her hall under the mountain, all her monsters are at the shield over the inn.
// It is only for show: the shield holds however long he takes, nothing in the town is touched, and the day's clock stands still
// (content.ts), so there is no hurry. If he comes back up without beating her they draw back, and are there again the next time.
// Once she is gone and he leaves her hall, the night is over: he comes out on the mountain at first light, and walks home to a
// quiet town with the shield still standing. It goes down as he reaches it, and everybody comes out. No night comes to the town
// after it (`DefenseState.over`).
import { DOORS } from '../../../game/areas/town';
import { INN_SHIELD, TOWN } from '../../../game/defense/state';
import { letOut, shelterAll } from '../../../game/defense/night';
import type { GameEvent } from '../../../game/events';
import { walkBack } from '../../../game/gossip';
import { areaIn } from '../../../game/here';
import { endDay } from '../../../game/time';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { APART, FIRST_OUT, HALL, NEAR, OUTSIDE, STAIR, WAITS_UNTIL } from './tables';

/** The night is over: the next morning, with him before the old stair on the mountain and everybody still inside the inn. */
function dayBreaks(world: World, events: GameEvent[]): void {
  world.siege.phase = 'dawn';
  events.push({ type: 'siege-broke' });
  shelterAll(world);
  // whatever was to come tonight was this, and nobody is left to send another
  world.defense.doneDay = world.time.day;
  world.defense.over = true;
  const outside = areaIn(world, OUTSIDE), stair = outside.exits.find(e => e.id === STAIR);
  endDay(world, events, 'dawn', { area: OUTSIDE, ...(stair ? { x: (stair.x0 + stair.x1) / 2, y: stair.y1 + 24 } : outside.start) });
}

function stepSiege(world: World, events: GameEvent[]): void {
  const s = world.siege, m = world.mage, won = world.duel.phase === 'over', here = m.area === HALL && world.descent.open;
  switch (s.phase) {
    case 'before':
      if (!here || won) return;
      s.phase = 'on';
      events.push({ type: 'siege-began', first: !s.shown });
      s.shown = true;
      return;
    case 'on':
      if (won) { if (!here) dayBreaks(world, events); }
      else if (!here) { s.phase = 'before'; events.push({ type: 'siege-paused' }); }
      return;
    case 'dawn': {
      // in front of the inn, where he sees them come out
      const near = m.area === TOWN && m.y >= DOORS.inn.y && Math.hypot(m.x - INN_SHIELD.x, m.y - INN_SHIELD.y) <= NEAR;
      if (!near && world.time.minutes < WAITS_UNTIL) return;
      s.phase = 'opens'; s.wait = FIRST_OUT;
      events.push({ type: 'siege-ended', x: INN_SHIELD.x, y: INN_SHIELD.y });
      return;
    }
    case 'opens': {
      // one after another while he is there to see it, and else all at once
      if (m.area === TOWN && --s.wait > 0) return;
      s.wait = APART;
      for (let a = letOut(world); a; a = m.area === TOWN ? null : letOut(world)) {
        walkBack(world, a);
        events.push({ type: 'villager-out', villager: a.id, x: DOORS.inn.x, y: DOORS.inn.y });
      }
      if (!world.defense.sheltered.length) s.phase = 'over';
      return;
    }
    case 'over': return;
  }
}

/** Before the monsters' step, as the defense night's own morning is, so that whatever a new day brings back is back. */
export const siegeRules: FeatureRules = { foes: stepSiege };
