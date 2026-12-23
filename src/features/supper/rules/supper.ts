// Supper in the town square: what every third night becomes once the mage queen is gone and no monster comes to the town any
// more (`DefenseState.over`).
//
// The day she is beaten is the first of them (or the next, if it is late by then), and somebody asks him to it. At SETS_AT the
// table and the four lanterns are carried out to the square, one piece after another if he is there to see it. At BELL_AT
// the inn's bell rings and everybody leaves their evening for the table and waits for him until ENDS_AT. When he sits
// down with them they eat and talk (talk.ts; the scene of it is ../look/), he gets up well rested and a better friend of them all,
// and they go home. The first supper he sits down to is the last scene of the story. Nothing is lost by missing one.
//
// The lanterns are the stones that fed the shield, and still take a spell of the element on them.
import { setState, type Actor } from '../../../game/actors';
import type { Prop } from '../../../game/area';
import { eventsOf, type GameEvent } from '../../../game/events';
import { dropFlights } from '../../../game/flights';
import { walkBack, walkOn } from '../../../game/gossip';
import { stateIn } from '../../../game/here';
import { lines } from '../../../game/script';
import { told } from '../../../game/story';
import { addFriendship, facingToward } from '../../../game/villagers';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { allOut, guest, guests, hostOf, isSupperDay, seatOf, SQUARE } from './reading';
import { lampOf, piecesOf, TABLE_ID } from './stands';
import { APART, ASKS_NEAR, BELL_AT, DONE_AT, ENDS_AT, FRIENDS, LAMPS, LANTERNS, MAGE_SEAT, PIECES, SEATS, SETS_AT, SITS_AT, SUPPER_USE, TABLE } from './tables';
import { firstSupper, laterSupper } from './talk';

/** No hour of a day may go back: the clock is at least here now. */
function atLeast(world: World, minutes: number): void {
  if (world.time.minutes >= minutes) return;
  world.time.minutes = minutes;
  world.time.tick = 0;
}

/** Whoever has the word asks him to the first one, as he comes near them. */
function ask(world: World, events: GameEvent[]): void {
  const s = world.supper, m = world.mage, host = hostOf(world), a = host === undefined ? undefined : guest(world, host);
  if (!a || m.area !== SQUARE || m.hp <= 0 || world.time.minutes >= BELL_AT || Math.hypot(a.x - m.x, a.y - m.y) > ASKS_NEAR) return;
  s.asked = true;
  a.dir = facingToward(m.x - a.x, m.y - a.y) ?? a.dir;
  setState(a, 'idle');
  events.push({ type: 'supper-asked', villager: a.id, lines: lines('supper.asks').map(l => told(world, l)), x: a.x, y: a.y });
}

/** Does anybody stand on the ground this prop would block? */
function stoodOn(p: Prop, actors: readonly Actor[]): boolean {
  const s = p.solid;
  return s !== undefined && actors.some(a => a.hp > 0 && Math.abs(a.x - p.x) < s.halfW + a.feet.halfW && a.y + a.feet.halfD > p.y - s.up && a.y - a.feet.halfD < p.y + s.down);
}

/** The next piece is set down, unless somebody stands where it goes. All of them at once with nobody to see it. */
function lay(world: World, events: GameEvent[]): void {
  const s = world.supper, seen = world.mage.area === SQUARE;
  if (seen && s.wait > 0) { s.wait--; return; }
  const all = piecesOf(s.lit, false);
  while (s.pieces < PIECES) {
    const p = all[s.pieces];
    if (!p || stoodOn(p, [...(seen ? [world.mage] : []), ...stateIn(world, SQUARE).actors])) return;
    s.pieces++;
    if (!seen) continue;
    s.wait = APART;
    events.push({ type: 'supper-piece', x: p.x, y: p.y, halfW: p.solid?.halfW ?? 0 });
    return;
  }
}

/** Everybody to their place: on foot while he is there to see it. */
function gather(world: World): void {
  const seen = world.mage.area === SQUARE;
  for (const a of guests(world)) {
    const seat = seatOf(SEATS[a.id] ?? 0);
    a.t++;
    if (!seen) { a.x = seat.x; a.y = seat.y; }
    else if (!walkOn(world, a, seat)) continue;
    a.dir = 'south';
    setState(a, 'idle');
  }
}

/** He sits down with them: everybody is in their place at once (the scene opens on it out of the dark). */
function sit(world: World, events: GameEvent[]): void {
  const s = world.supper, m = world.mage, first = s.been === 0, all = s.lit.every(Boolean);
  s.phase = 'eats';
  atLeast(world, SITS_AT);
  for (const a of guests(world)) {
    Object.assign(a, seatOf(SEATS[a.id] ?? 0));
    a.dir = 'south';
    setState(a, 'eat');
    addFriendship(world, events, a.id, FRIENDS + (all ? LANTERNS : 0));
  }
  Object.assign(m, seatOf(MAGE_SEAT), { dir: 'south', vx: 0, vy: 0, hp: m.maxHp, mana: m.maxMana });
  setState(m, 'idle');
  dropFlights(world);
  // whichever he left dark, somebody has put a torch to
  s.lit = LAMPS.map(() => true);
  events.push({ type: 'supper-began', first, lines: first ? firstSupper(world) : laterSupper(world), x: TABLE.x, y: TABLE.y });
  s.been++;
  s.sat = world.time.day;
}

/** It is over for tonight, and they walk home. The table and the lanterns stay out until the morning. */
function end(world: World, events: GameEvent[], sat: boolean): void {
  world.supper.phase = 'done';
  for (const a of guests(world)) { setState(a, 'idle'); walkBack(world, a, 'home'); }
  events.push({ type: 'supper-ended', sat });
}

/** Spells on the lanterns: one of its own element lights a stone for the night. */
function stepLamps(world: World, events: GameEvent[]): void {
  const s = world.supper;
  if (!s.pieces || world.mage.area !== SQUARE) return;
  for (const e of eventsOf(events, 'effect-landed')) {
    const i = e.target.kind === 'prop' ? lampOf(e.target.id) : null, lamp = i === null ? undefined : LAMPS[i];
    if (i === null || !lamp || s.lit[i] || e.effect.tag !== lamp.element) continue;
    s.lit = s.lit.map((on, k) => on || k === i);
    events.push({ type: 'supper-lamp', lamp: i, element: lamp.element, lit: s.lit.filter(Boolean).length, x: lamp.x, y: lamp.y });
  }
}

function stepSupper(world: World, events: GameEvent[]): void {
  const s = world.supper, t = world.time;
  // she is gone and everybody is out of the inn: tonight, if there is time to lay a table
  if (!s.first) {
    if (world.siege.phase !== 'over' || hostOf(world) === undefined) return;
    s.first = t.minutes < SETS_AT ? t.day : t.day + 1;
  }
  // a new day: whatever was out is put away
  if (s.out && s.out !== t.day) Object.assign(s, { out: 0, pieces: 0, wait: 0, phase: 'none', lit: LAMPS.map(() => false) });
  if (!s.asked && !s.been) ask(world, events);
  stepLamps(world, events);
  switch (s.phase) {
    case 'none':
      if (!isSupperDay(world) || t.minutes < SETS_AT || hostOf(world) === undefined) return;
      s.phase = 'laid'; s.out = t.day;
      events.push({ type: 'supper-laid' });
      return;
    case 'laid':
      if (!allOut(world)) { lay(world, events); return; }
      if (t.minutes < BELL_AT) return;
      s.phase = 'on'; s.asked = true;
      events.push({ type: 'supper-bell' });
      return;
    case 'on':
      if (world.mage.hp > 0 && eventsOf(events, 'interact').some(e => e.use === SUPPER_USE && e.target.kind === 'prop' && e.target.id === TABLE_ID)) { sit(world, events); return; }
      if (t.minutes >= ENDS_AT || !guests(world).length) { end(world, events, false); return; }
      gather(world);
      return;
    case 'eats':
      atLeast(world, DONE_AT);
      end(world, events, true);
      return;
    case 'done': return;
  }
}

export const supperRules: FeatureRules = { step: stepSupper };
