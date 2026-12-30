// The night itself: the villagers walking to the inn after the bell, the night beginning, the waves walking in
// from the gates, and how it ends (the inn held, or the door broken) and the morning after.
import { alive, dirToward, newActor, setState, type Actor } from '../actors';
import { moveActor, roomNear } from '../area';
import { DOORS } from '../areas/town';
import { STEP_HZ } from '../clock';
import { wardRow } from '../data/wards';
import { isBoss } from '../data/monsters';
import { GATES, waveCount, wavesOf } from '../data/waves';
import type { GameEvent } from '../events';
import { dropFlights } from '../flights';
import { isDown, knockOut, settle } from '../hitFeel';
import { removeMonsters, spawnMonster } from '../monsters/state';
import { grant } from '../progress';
import { endDay } from '../time';
import { addFriendship, VILLAGER_SPEED } from '../villagers';
import { wayTo } from './field';
import { raise } from './placing';
import { DEFENSE, INN_DOOR, INN_SHIELD, isDefenseActor, isNightMonster, MONSTER_FEET, nightReward, shieldAhead, TOWN, town, townActors, type Night } from './state';
import type { World } from '../world';
import { stateIn } from '../here';
import { must } from '../../must';

/** Take a villager off the map and into the inn. */
function shelter(world: World, events: GameEvent[], a: Actor): void {
  const list = townActors(world), i = list.indexOf(a);
  if (i < 0) return;
  list.splice(i, 1);
  world.defense.sheltered.push(a);
  events.push({ type: 'villager-sheltered', villager: a.id, x: a.x, y: a.y });
}

/** Everybody who is outside goes in, wherever they are, with nobody watching. */
export function shelterAll(world: World): void {
  for (const a of townActors(world).filter(a => a.kind === 'villager' && alive(a))) shelter(world, [], a);
}
/** The next living villager in the inn comes out at its door. Null once nobody is left inside. */
export function letOut(world: World): Actor | null {
  const inside = world.defense.sheltered;
  for (let a = inside.shift(); a; a = inside.shift()) {
    if (!alive(a)) continue;
    a.x = DOORS.inn.x; a.y = DOORS.inn.y; a.dir = 'south'; setState(a, 'idle');
    townActors(world).push(a);
    return a;
  }
  return null;
}

/** Between the bell and the night: every villager walks to the inn's door and goes in. Nobody watching, they are simply inside. */
export function stepShelter(world: World, events: GameEvent[]): void {
  const d = world.defense;
  const out = townActors(world).filter(a => a.kind === 'villager' && alive(a));
  if (d.bellDay !== world.time.day) { d.bellDay = world.time.day; events.push({ type: 'bell-rang', day: world.time.day }); }
  for (const a of out) {
    if (world.mage.area !== TOWN || Math.hypot(a.x - DOORS.inn.x, a.y - DOORS.inn.y) <= 14) { shelter(world, events, a); continue; }
    const next = wayTo(world, DOORS.inn, a.x, a.y) ?? DOORS.inn;
    const dx = next.x - a.x, dy = next.y - a.y, len = Math.hypot(dx, dy) || 1, s = Math.min(len, VILLAGER_SPEED / STEP_HZ);
    // villagers pass each other, as on their own routes, and wait for anyone else
    const others = [world.mage, ...townActors(world).filter(o => o.kind !== 'villager')];
    a.t++;
    if (moveActor(town(world), others, a, (dx / len) * s, (dy / len) * s)) {
      a.dir = dirToward(dx, dy);
      setState(a, 'walk');
    } else setState(a, 'idle');
  }
}

/** Put the mage somewhere, stopping whatever he was doing. */
function bringMage(world: World, events: GameEvent[], x: number, y: number): void {
  const m = world.mage, from = m.area;
  m.area = TOWN;
  const at = roomNear(town(world), x, y, m.feet, townActors(world), m);
  m.x = at.x; m.y = at.y;
  m.state = 'idle'; m.t = 0; m.casting = null; m.castSteps = 0; m.castQueued = false; m.using = null; m.vx = 0; m.vy = 0;
  dropFlights(world);
  if (from !== TOWN) events.push({ type: 'area-changed', from, to: TOWN });
}

export function beginNight(world: World, events: GameEvent[]): void {
  const d = world.defense, list = townActors(world);
  // the mage is called to the square wherever he was, and everyone still outside is in
  if (world.mage.area !== TOWN) bringMage(world, events, town(world).start.x, town(world).start.y);
  for (const a of list.filter(a => a.kind === 'villager' && alive(a))) shelter(world, events, a);
  list.push(newActor({ id: INN_DOOR.id, kind: 'obstacle', team: 'town', row: 'inn-door', x: INN_DOOR.x, y: INN_DOOR.y, maxHp: DEFENSE.innHp, feet: { halfW: 12, halfD: 4 } }));
  d.night = { day: world.time.day, phase: 'fight', arrived: 0, wave: 0, queue: [], gap: 0, sent: 0, out: [], killed: 0, innHp: DEFENSE.innHp, after: 0, hurt: [], died: [] };
  events.push({ type: 'night-started', day: world.time.day });
  for (const p of d.placed) if (wardRow(p.ward)?.kind === 'barrier') raise(world, events, p);
  // the shield the tower's rune stones were charged for opens over the inn (the raising's own step puts the stones out)
  const hp = shieldAhead(world), r = DEFENSE.shieldRadius;
  if (!hp) return;
  list.push(newActor({ ...INN_SHIELD, kind: 'obstacle', team: 'town', row: 'inn-shield', maxHp: hp, feet: { halfW: r, halfD: r, round: true } }));
  d.night.shield = { hp, max: hp };
  events.push({ type: 'shield-raised', hp, x: INN_SHIELD.x, y: INN_SHIELD.y });
}

export function stepNight(world: World, events: GameEvent[], n: Night): void {
  const d = world.defense, list = townActors(world), m = world.mage;
  if (n.phase !== 'fight') {
    if (++n.after >= DEFENSE.after) endNight(world, events, n);
    return;
  }
  // a knockout on the night loses it (decided by Wes, 2026-12-15): with the mage down, the monsters break into the
  // inn. He lies there until the morning after, which settles him.
  if (isDown(world) && !d.wasDown) {
    knockOut(world, DEFENSE.after + STEP_HZ);
    const door = list.find(a => a.id === INN_DOOR.id);
    if (door) door.hp = 0;
    lose(world, events, n);
    return;
  }

  // barriers that were broken since the last step
  for (let i = d.placed.length - 1; i >= 0; i--) {
    const p = d.placed[i];
    if (!p || wardRow(p.ward)?.kind !== 'barrier' || list.some(a => a.id === p.id && alive(a))) continue;
    d.placed.splice(i, 1);
    events.push({ type: 'barrier-broken', id: p.id, x: p.x, y: p.y });
  }
  // the shield over the inn, as the last step left it
  if (n.shield && n.shield.hp > 0) {
    n.shield.hp = Math.max(0, list.find(a => a.id === INN_SHIELD.id)?.hp ?? 0);
    if (!n.shield.hp) events.push({ type: 'shield-broken', x: INN_SHIELD.x, y: INN_SHIELD.y });
  }
  // who is left of the monsters sent
  const before = n.out.length;
  n.out = n.out.filter(id => list.some(a => a.id === id && alive(a)));
  n.killed += before - n.out.length;
  // the boss has fallen
  if (n.boss !== undefined && !n.out.includes(n.boss)) { events.push({ type: 'boss-fell', actor: n.boss, day: n.day }); delete n.boss; }

  const door = list.find(a => a.id === INN_DOOR.id);
  n.innHp = door ? door.hp : 0;
  if (!door || !alive(door)) { lose(world, events, n); return; }

  // the groups whose time has come join the queue at their gates, and the queue walks in one at a time
  const since = world.time.minutes - DEFENSE.start;
  const waves = wavesOf(n.day);
  for (let w = waves[n.arrived]; w && w.at <= since; w = waves[n.arrived]) {
    n.arrived++;
    if (w.wave > n.wave) { n.wave = w.wave; events.push({ type: 'wave-started', wave: w.wave, of: waveCount(n.day) }); }
    for (let i = 0; i < w.count; i++) n.queue.push({ monster: w.monster, gate: w.gate, ...(w.hp === undefined ? {} : { hp: w.hp }) });
  }
  if (n.gap > 0) n.gap--;
  if (n.queue.length && n.gap === 0) {
    // one from each gate that has somebody waiting
    const gates = new Set<string>();
    n.queue = n.queue.filter(q => {
      if (gates.has(q.gate)) return true;
      gates.add(q.gate);
      const g = must(GATES[q.gate], `the gate ${q.gate}`), id = `night:${++n.sent}`;
      const at = roomNear(town(world), g.x, g.y, MONSTER_FEET, [m, ...list]);
      const a = spawnMonster(world, TOWN, q.monster, id, at.x, at.y, q.hp ?? 1);
      const b = must(world.monsters.brains[id], `the brain of ${id}`);
      b.march = true; b.home = { x: DOORS.inn.x, y: DOORS.inn.y };
      n.out.push(id);
      events.push({ type: 'monster-arrived', actor: id, row: q.monster, gate: q.gate, x: at.x, y: at.y });
      if (isBoss(q.monster)) { n.boss = id; events.push({ type: 'boss-arrived', actor: id, row: q.monster, gate: q.gate, hp: a.maxHp, x: at.x, y: at.y }); }
      return false;
    });
    n.gap = DEFENSE.spawnGap;
  }

  const allIn = n.arrived >= waves.length && n.queue.length === 0;
  // the monsters give up when the night's time is out, but never while their boss still stands
  if ((allIn && n.out.length === 0) || (world.time.minutes >= DEFENSE.end && n.boss === undefined)) win(world, events, n);
}

/** The inn held: the monsters still in town run, and the town pays its mage. */
function win(world: World, events: GameEvent[], n: Night): void {
  const list = townActors(world);
  n.phase = 'won';
  for (const a of removeMonsters(world, TOWN, isNightMonster).reverse()) events.push({ type: 'monster-fled', actor: a.id, row: a.row, x: a.x, y: a.y });
  world.monsters.spits = [];
  n.out = [];
  const door = list.find(a => a.id === INN_DOOR.id);
  if (door) n.innHp = door.hp;
  const reward = nightReward(n.day);
  grant(world, events, reward);
  for (const a of world.defense.sheltered) addFriendship(world, events, a.id, DEFENSE.rewardFriendship);
  events.push({ type: 'night-ended', day: n.day, result: 'won', killed: n.killed, innHp: n.innHp, reward, lostGold: 0, hurt: [], died: [] });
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
  const d = world.defense, area = stateIn(world, TOWN);
  removeMonsters(world, TOWN, isNightMonster);
  area.actors = area.actors.filter(a => !isDefenseActor(a));
  // barriers that were never broken sink back and wait for the next night; the living villagers come out
  while (letOut(world));
  d.doneDay = n.day;
  d.last = n.phase === 'won' ? 'won' : 'lost';
  d.night = null;
  d.wasDown = false;
  settle(world);
  endDay(world, events, d.last === 'won' ? 'defended' : 'overrun');
}
