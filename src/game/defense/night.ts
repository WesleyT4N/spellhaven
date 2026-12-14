// The night itself: the villagers walking to the inn after the bell, the night beginning, the waves walking in
// from the gates, and how it ends (the inn held, or the door broken) and the morning after.
import { alive, DIRS, newActor, setState, type Actor } from '../actors';
import { moveActor, roomNear } from '../area';
import { DOORS } from '../areas/town';
import { STEP_HZ } from '../clock';
import { wardRow } from '../data/wards';
import { GATES, WAVE_COUNT, WAVES } from '../data/waves';
import type { GameEvent } from '../events';
import { isDown } from '../hitFeel';
import { spawnMonster } from '../monsters';
import { grant } from '../progress';
import { endDay } from '../time';
import { addFriendship, VILLAGER_SPEED } from '../villagers';
import type { World } from '../world';
import { wayToInn } from './field';
import { raise } from './placing';
import { DEFENSE, INN_DOOR, isDefenseActor, isNightMonster, MONSTER_FEET, TOWN, town, townActors, type Night } from './state';

/** Take a villager off the map and into the inn. */
function shelter(world: World, events: GameEvent[], a: Actor): void {
  const list = townActors(world), i = list.indexOf(a);
  if (i < 0) return;
  list.splice(i, 1);
  world.defense.sheltered.push(a);
  events.push({ type: 'villager-sheltered', villager: a.id, x: a.x, y: a.y });
}

/** Between the bell and the night: every villager walks to the inn's door and goes in. Nobody watching, they are simply inside. */
export function stepShelter(world: World, events: GameEvent[]): void {
  const d = world.defense;
  const out = townActors(world).filter(a => a.kind === 'villager' && alive(a));
  if (d.bellDay !== world.time.day) { d.bellDay = world.time.day; events.push({ type: 'bell-rang', day: world.time.day }); }
  for (const a of out) {
    if (world.mage.area !== TOWN || Math.hypot(a.x - DOORS.inn.x, a.y - DOORS.inn.y) <= 14) { shelter(world, events, a); continue; }
    const next = wayToInn(world, a.x, a.y) ?? DOORS.inn;
    const dx = next.x - a.x, dy = next.y - a.y, len = Math.hypot(dx, dy) || 1, s = Math.min(len, VILLAGER_SPEED / STEP_HZ);
    // villagers pass each other, as on their own routes, and wait for anyone else
    const others = [world.mage, ...townActors(world).filter(o => o.kind !== 'villager')];
    a.t++;
    if (moveActor(town(), others, a, (dx / len) * s, (dy / len) * s)) {
      a.dir = DIRS[((Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) % 8) + 8) % 8];
      setState(a, 'walk');
    } else setState(a, 'idle');
  }
}

/** Put the mage somewhere, stopping whatever he was doing. */
function bringMage(world: World, events: GameEvent[], x: number, y: number): void {
  const m = world.mage, from = m.area;
  m.area = TOWN;
  const at = roomNear(town(), x, y, m.feet, townActors(world), m);
  m.x = at.x; m.y = at.y;
  m.state = 'idle'; m.t = 0; m.casting = null; m.castSteps = 0; m.castQueued = false; m.using = null; m.vx = 0; m.vy = 0;
  world.spells.shots = [];
  world.monsters.spits = [];
  if (from !== TOWN) events.push({ type: 'area-changed', from, to: TOWN });
}

export function beginNight(world: World, events: GameEvent[]): void {
  const d = world.defense, list = townActors(world);
  // the mage is called to the square wherever he was, and everyone still outside is in
  if (world.mage.area !== TOWN) bringMage(world, events, town().start.x, town().start.y);
  for (const a of list.filter(a => a.kind === 'villager' && alive(a))) shelter(world, events, a);
  list.push(newActor({ id: INN_DOOR.id, kind: 'obstacle', team: 'town', row: 'inn-door', x: INN_DOOR.x, y: INN_DOOR.y, maxHp: DEFENSE.innHp, feet: { halfW: 12, halfD: 4 } }));
  d.night = { day: world.time.day, phase: 'fight', arrived: 0, wave: 0, queue: [], gap: 0, sent: 0, out: [], killed: 0, innHp: DEFENSE.innHp, after: 0, hurt: [], died: [] };
  events.push({ type: 'night-started', day: world.time.day });
  for (const p of d.placed) if (wardRow(p.ward)?.kind === 'barrier') raise(world, events, p);
}

export function stepNight(world: World, events: GameEvent[], n: Night): void {
  const d = world.defense, list = townActors(world), m = world.mage;
  if (n.phase !== 'fight') {
    if (++n.after >= DEFENSE.after) endNight(world, events, n);
    return;
  }
  // a knockout on the night: he lies there longer, and wakes at the inn's door with part of his health
  const f = world.monsters.feel;
  if (isDown(world) && !d.wasDown) { f.down = DEFENSE.knockout; f.downFor = DEFENSE.knockout; }
  if (!isDown(world) && d.wasDown && m.hp > 0) {
    m.hp = Math.max(1, Math.round(m.maxHp * DEFENSE.wakeHp));
    const at = roomNear(town(), DOORS.inn.x, DOORS.inn.y + 14, m.feet, list, m);
    m.x = at.x; m.y = at.y;
  }

  // barriers that were broken since the last step
  for (let i = d.placed.length - 1; i >= 0; i--) {
    const p = d.placed[i];
    if (wardRow(p.ward)?.kind !== 'barrier' || list.some(a => a.id === p.id && alive(a))) continue;
    d.placed.splice(i, 1);
    events.push({ type: 'barrier-broken', id: p.id, x: p.x, y: p.y });
  }
  // who is left of the monsters sent
  const before = n.out.length;
  n.out = n.out.filter(id => list.some(a => a.id === id && alive(a)));
  n.killed += before - n.out.length;

  const door = list.find(a => a.id === INN_DOOR.id);
  n.innHp = door ? door.hp : 0;
  if (!door || !alive(door)) { lose(world, events, n); return; }

  // the groups whose time has come join the queue at their gates, and the queue walks in one at a time
  const since = world.time.minutes - DEFENSE.start;
  while (n.arrived < WAVES.length && WAVES[n.arrived].at <= since) {
    const w = WAVES[n.arrived++];
    if (w.wave > n.wave) { n.wave = w.wave; events.push({ type: 'wave-started', wave: w.wave, of: WAVE_COUNT }); }
    for (let i = 0; i < w.count; i++) n.queue.push({ monster: w.monster, gate: w.gate });
  }
  if (n.gap > 0) n.gap--;
  if (n.queue.length && n.gap === 0) {
    // one from each gate that has somebody waiting
    const gates = new Set<string>();
    n.queue = n.queue.filter(q => {
      if (gates.has(q.gate)) return true;
      gates.add(q.gate);
      const g = GATES[q.gate], id = `night:${++n.sent}`;
      const at = roomNear(town(), g.x, g.y, MONSTER_FEET, [m, ...list]);
      spawnMonster(world, TOWN, q.monster, id, at.x, at.y);
      const b = world.monsters.brains[id];
      b.march = true; b.home = { x: DOORS.inn.x, y: DOORS.inn.y };
      n.out.push(id);
      events.push({ type: 'monster-arrived', actor: id, row: q.monster, gate: q.gate, x: at.x, y: at.y });
      return false;
    });
    n.gap = DEFENSE.spawnGap;
  }

  const allIn = n.arrived >= WAVES.length && n.queue.length === 0;
  if ((allIn && n.out.length === 0) || world.time.minutes >= DEFENSE.end) win(world, events, n);
}

/** The inn held: the monsters still in town run, and the town pays its mage. */
function win(world: World, events: GameEvent[], n: Night): void {
  const list = townActors(world);
  n.phase = 'won';
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if (!isNightMonster(a)) continue;
    list.splice(i, 1);
    delete world.monsters.brains[a.id];
    events.push({ type: 'monster-fled', actor: a.id, row: a.row, x: a.x, y: a.y });
  }
  world.monsters.spits = [];
  n.out = [];
  const door = list.find(a => a.id === INN_DOOR.id);
  if (door) n.innHp = door.hp;
  grant(world, events, DEFENSE.reward);
  for (const a of world.defense.sheltered) addFriendship(world, events, a.id, DEFENSE.rewardFriendship);
  events.push({ type: 'night-ended', day: n.day, result: 'won', killed: n.killed, innHp: n.innHp, reward: DEFENSE.reward, lostGold: 0, hurt: [], died: [] });
}

/** The door is down: everyone inside is hurt, the weakest may not live, and the monsters carry off part of the mage's gold. */
function lose(world: World, events: GameEvent[], n: Night): void {
  n.phase = 'lost';
  n.innHp = 0;
  for (const a of world.defense.sheltered) {
    if (!alive(a)) continue;
    a.hp = Math.max(0, a.hp - DEFENSE.lossHurt);
    if (alive(a)) n.hurt.push(a.id);
    else { n.died.push(a.id); events.push({ type: 'actor-died', actor: a.id, kind: 'villager', row: a.row, source: 'night', x: DOORS.inn.x, y: DOORS.inn.y }); }
  }
  const lostGold = Math.floor(world.progress.gold * DEFENSE.lossGold);
  world.progress.gold -= lostGold;
  events.push({ type: 'night-ended', day: n.day, result: 'lost', killed: n.killed, innHp: 0, reward: {}, lostGold, hurt: [...n.hurt], died: [...n.died] });
}

/** The morning after: everything the night put on the map comes off it, the villagers come out, and the day ends. */
function endNight(world: World, events: GameEvent[], n: Night): void {
  const d = world.defense, area = world.areas[TOWN];
  for (const a of area.actors) if (isNightMonster(a)) delete world.monsters.brains[a.id];
  area.actors = area.actors.filter(a => !isNightMonster(a) && !isDefenseActor(a));
  // barriers that were never broken sink back and wait for the next night; the living villagers come out
  for (const a of d.sheltered) if (alive(a)) { a.x = DOORS.inn.x; a.y = DOORS.inn.y; setState(a, 'idle'); area.actors.push(a); }
  d.sheltered = [];
  d.doneDay = n.day;
  d.last = n.phase === 'won' ? 'won' : 'lost';
  d.night = null;
  d.wasDown = false;
  const f = world.monsters.feel;
  f.down = 0; f.slow = 0; f.stop = 0;
  endDay(world, events, d.last === 'won' ? 'defended' : 'overrun');
}
