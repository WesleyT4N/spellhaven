// The two looks in on the town (scenes/overlays/vision.ts): her monsters gathering and closing in on the shield as he goes down
// the old stair, and what they do once she is gone. Each is a stand-in made from the World as it is, so it is his town with what
// he has built in it, and none of it happens to the real one. Who stands where, the shots and the timings are Claude's picks.
import { dirToward, setState, type Actor } from '../../../game/actors';
import { roomNear } from '../../../game/area';
import { DOORS } from '../../../game/areas/town';
import { isDefenseDay } from '../../../game/calendar';
import { monsterRow } from '../../../game/data/monsters';
import { bossOf, castOf, GATES } from '../../../game/data/waves';
import { DEFENSE, INN_SHIELD, innShield, TOWN, town, townActors } from '../../../game/defense/state';
import { wayTo } from '../../../game/defense/field';
import { letOut, shelterAll } from '../../../game/defense/night';
import { removeMonsters, spawnMonster } from '../../../game/monsters';
import { told } from '../../../game/story';
import { lines } from '../../../game/script';
import type { World } from '../../../game/world';
import { must } from '../../../must';
import type { Vision } from '../../../scenes/overlays/vision';

/** The raids before this day are small ones: whoever comes, the look in shows one of the great ones. */
const GREAT = 13;
/** The hour they are seen gathering, and the hour she falls. */
const DUSK = DEFENSE.start - 25, LATE = 23 * 60;
/** Steps from the second line until the shield opens, and from the first line of the other until they stop hitting it. */
const RISE = 70, STOP = 130;
/** How long the sky takes to go from night to first light, in steps, and how many minutes of the evening's sky that is, backwards. */
const LIGHTER = 420, SKY = 200;

/** A stand-in for the World in which the mage is out of everybody's way and nothing goes on in the town by itself. */
function standIn(real: World): World {
  const w = structuredClone(real), m = w.mage;
  m.area = TOWN; m.x = INN_SHIELD.x; m.y = INN_SHIELD.y; m.state = 'idle'; m.casting = null; m.lock = null; m.hp = m.maxHp;
  w.crossing = 0;
  w.descent.below = false;
  w.siege = { phase: 'over', shown: true, wait: 0 };
  w.time.day = Math.max(w.time.day, GREAT);
  while (!isDefenseDay(w.time.day)) w.time.day++;
  // its bell has rung and its signs have been seen
  Object.assign(w.defense, { placed: [], night: null, doneDay: 0, bellDay: w.time.day, omens: { day: w.time.day, shown: ['morning', 'scout', 'dusk'] } });
  w.floors.light = true;
  w.floors.charge = w.floors.charge.map(() => true);
  removeMonsters(w, TOWN, () => true);
  shelterAll(w);
  return w;
}

const setClock = (w: World, minutes: number): void => { w.time.minutes = minutes; w.time.tick = 0; };

/** Stand the kinds of a great raid at these places, its boss at the first. */
function muster(w: World, spots: ReadonlyArray<{ x: number; y: number }>): Actor[] {
  const boss = bossOf(w.time.day), kinds = castOf(w.time.day).filter(k => k !== boss);
  return spots.map((s, i) => {
    const row = i === 0 ? boss : must(kinds[i % kinds.length], 'a kind of monster'), feet = monsterRow(row).boss?.feet ?? { halfW: 9, halfD: 4 };
    const at = roomNear(town(w), s.x, s.y, feet, townActors(w)), a = spawnMonster(w, TOWN, row, `siege:${i}`, at.x, at.y);
    a.dir = dirToward(INN_SHIELD.x - at.x, INN_SHIELD.y - at.y);
    a.t = i * 11;
    return a;
  });
}

/** `n` places round the middle of the shield, `from` pixels out and the next two `more` and twice `more` further. The first, the boss's, is in the south-west, clear of the talk box. */
const ring = (n: number, from: number, more: number): Array<{ x: number; y: number }> => Array.from({ length: n }, (_, i) => {
  const turn = Math.PI * (0.8 + 2 * i / n), r = from + (i % 3) * more;
  return { x: INN_SHIELD.x + Math.cos(turn) * r, y: INN_SHIELD.y + Math.sin(turn) * r };
});

/** At the east gate as he goes down: the boss behind and everybody else before it, on both sides of the road. */
const GATE = must(GATES.east, 'the east gate');
const CROWD: ReadonlyArray<readonly [number, number]> = [[-112, -8], [-214, 8], [-184, -20], [-172, 26], [-150, 8], [-128, 30], [-140, -38], [-250, -10], [-240, 28], [-206, 40], [-78, 22], [-70, -34], [-278, 12]];

/** As he goes down to her: they gather, the shield opens, and it holds. */
export function gathers(real: World): Vision {
  const world = standIn(real);
  setClock(world, DUSK);
  muster(world, CROWD.map(([x, y]) => ({ x: GATE.x + x, y: GATE.y + y })));
  const inn = { x: INN_SHIELD.x, y: INN_SHIELD.y };
  return {
    world, lines: lines('siege.gathers').map(l => told(real, l)),
    shots: [
      { x: GATE.x - 166, y: GATE.y - 6, zoom: 1.3, pitch: 36, turn: -5 },
      { x: inn.x, y: inn.y + 40, zoom: 1.1, pitch: 33, turn: 6 },
      { x: inn.x, y: inn.y + 62, zoom: 0.8, pitch: 46, turn: -4 },
    ],
    play(w, line, t, hand) {
      if (line === 0) { if (t === 20) hand.sound('siege-gathers'); setClock(w, DUSK); w.monsters.calm = true; return; }
      if (line === 1 && t === 0) {
        // the camera is on its way to the inn: they are round it by the time it is there, and the last two run in
        removeMonsters(w, TOWN, a => a.id.startsWith('siege:'));
        for (const a of muster(w, ring(24, 236, 48))) { const b = w.monsters.brains[a.id]; if (b) { b.march = true; b.home = { x: DOORS.inn.x, y: DOORS.inn.y }; } }
        for (const dx of [-88, 70]) { const v = letOut(w); if (v) { const at = roomNear(town(w), DOORS.inn.x + dx, DOORS.inn.y + 34, v.feet, townActors(w), v); v.x = at.x; v.y = at.y; } }
      }
      const shield = innShield(w);
      if (!w.defense.night) setClock(w, line === 1 && t < RISE ? DUSK : DEFENSE.start);
      w.monsters.calm = !shield;
      // nobody is beaten here, neither the shield nor what it stings
      if (shield) shield.hp = shield.maxHp;
      for (const a of townActors(w)) if (a.kind === 'monster') a.hp = a.maxHp;
    },
  };
}

/** As he leaves her hall: they stop, look at each other, and go home as it grows light. */
export function breaks(real: World): Vision {
  const world = standIn(real);
  // the night is long decided: only the shield still stands
  world.defense.doneDay = world.time.day;
  world.monsters.calm = true;
  setClock(world, LATE);
  const them = muster(world, ring(20, DEFENSE.shieldRadius + 20, 24)).map(a => a.id), gates = Object.values(GATES);
  return {
    world, lines: lines('siege.breaks').map(l => told(real, l)),
    shots: [
      { x: INN_SHIELD.x, y: INN_SHIELD.y + 60, zoom: 1.15, pitch: 32, turn: -6 },
      { x: INN_SHIELD.x, y: INN_SHIELD.y + 62, zoom: 0.8, pitch: 45, turn: 4 },
    ],
    play(w, line, t, hand) {
      const all = townActors(w).filter(a => them.includes(a.id));
      setClock(w, line === 0 ? LATE : Math.round(LATE - SKY * Math.min(1, t / LIGHTER)));
      hand.hold('siege-dome', 'inn-dome-0', INN_SHIELD.x, INN_SHIELD.y);
      if (line === 1 && t === 10) hand.sound('siege-goes');
      all.forEach((a, i) => {
        if (line === 0) {
          const inward = dirToward(INN_SHIELD.x - a.x, INN_SHIELD.y - a.y);
          if (t < STOP) {
            a.dir = inward;
            if ((t + i * 13) % 58 === 0) { setState(a, 'strike'); land(a, hand); } else if (a.state === 'strike' && a.t >= monsterRow(a.row).strike) setState(a, 'idle');
          } else {
            if (a.state !== 'idle') setState(a, 'idle');
            // one after another they turn to whoever stands next to them, and to the other side
            const turn = Math.floor((t - STOP + i * 9) / 55), next = all[(i + (turn % 2 ? 1 : all.length - 1)) % all.length];
            if (t - STOP > i * 6 && next) a.dir = dirToward(next.x - a.x, next.y - a.y);
          }
          return;
        }
        if (t < i * 9) return;
        const gate = gates.reduce((best, g) => (Math.hypot(g.x - a.x, g.y - a.y) < Math.hypot(best.x - a.x, best.y - a.y) ? g : best));
        const to = wayTo(w, gate, a.x, a.y);
        if (!to) { removeMonsters(w, TOWN, o => o === a); return; }
        const dx = to.x - a.x, dy = to.y - a.y, len = Math.hypot(dx, dy) || 1, s = Math.min(len, 0.75);
        if (a.state !== 'approach') setState(a, 'approach');
        a.x += dx / len * s; a.y += dy / len * s; a.dir = dirToward(dx, dy);
      });
    },
  };
}

/** A blow on the skin of the shield, from where this one stands. */
function land(a: Actor, hand: Parameters<Vision['play']>[3]): void {
  const dx = a.x - INN_SHIELD.x, dy = a.y - INN_SHIELD.y, k = DEFENSE.shieldRadius / (Math.hypot(dx, dy) || 1);
  hand.burst('inn-dome-hit', INN_SHIELD.x + dx * k, INN_SHIELD.y + dy * k);
  hand.sound('shield-hit');
}
