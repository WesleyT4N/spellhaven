// The defense night: the three defenses and placing them, the evening the villagers shelter, the night's waves and
// the way monsters walk to the inn (round a barrier, or through it), the shield over the inn, and how the night is won and lost.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { alive, type Actor } from '../src/game/actors';
import { canStand, terrainAtPx, TILE } from '../src/game/area';
import { DOORS, town } from '../src/game/areas/town';
import { countItem, heldItem } from '../src/game/bag';
import { itemRow } from '../src/game/data/items';
import { isBoss, MONSTERS } from '../src/game/data/monsters';
import { spellFor } from '../src/game/data/spells';
import { VILLAGERS } from '../src/game/data/villagers';
import { WARDS, wardRow } from '../src/game/data/wards';
import { bossOf, castOf, FIRST_RAID, GATES, raidOf, RAIDS, ROUND_BOSS_HP, waveCount, wavesOf, type WaveRow } from '../src/game/data/waves';
import { bossActor, clockHeld, crosses, DEFENSE, MOAT, mudOf, muddies, DEFENSES_UNLOCK, distToInn, fighting, INN_DOOR, innHealth, marchOn, minutesToNight, nightAhead, nightOn, feetOf, placeRefusal, raidWays, sheltering, wayToInn } from '../src/game/defense';
import { feetDist, innShield, isBarrier, MONSTER_FEET, shieldHealth } from '../src/game/defense/state';
import { eventsOf, type GameEvent } from '../src/game/events';
import { isDown } from '../src/game/hitFeel';
import { IDLE } from '../src/game/intent';
import { MONSTER, spawnMonster } from '../src/game/monsters';
import { unlocked } from '../src/game/progress';
import { loadSave, saveText } from '../src/game/save';
import { DAY_END, EVENING_START, NIGHT_START } from '../src/game/calendar';
import { canRest, HOME_AREA, NIGHT_STEPS_PER_MINUTE, STEPS_PER_MINUTE } from '../src/game/time';
import { hearts, villagerAlive } from '../src/game/villagers';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { NO_UI } from '../src/scenes/controls';
import { BagOverlay } from '../src/scenes/overlays/bag';
import { must } from '../src/must';
import { STATE_STEPS, stateOf } from '../src/game/states';
import { obj, parseObj } from './helpers/json';

const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const fresh = (script: string, seed = 3): World => { const w = newWorld(seed); play(w, script); return w; };
/** Everything a defense could cost, some of each defense ready made, and day 5 so they are unlocked. */
const STOCKED = 'calm; day 4; give thorn 12; give firewood 12; give shroom 12; give ore 12; give salt 12; give herb 12; give trap 6; give ward 12; give barrier 6; wait 1';
/** A clear patch of the square's south end, facing south. */
const ON_SQUARE = 'tp 24 17.5; face s';
/** The night under way (read through a call, so an earlier `night = null` in a test does not narrow it). */
const nightOf = (w: World): NonNullable<World['defense']['night']> => must(w.defense.night, 'a night under way');
const nightMonsters = (w: World): Actor[] => stateIn(w, 'town').actors.filter(a => a.id.startsWith('night:'));
const steps = (w: World, n: number, each?: () => void): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < n; i++) { out.push(...stepWorld(w, { ...IDLE })); each?.(); }
  return out;
};

// ---- the tables hang together
assert.deepEqual(WARDS.map(w => w.kind).sort(), ['barrier', 'trap', 'ward'], 'decided: a trap, a ward and a barrier');
for (const w of WARDS) {
  assert.ok(w.cost.length > 0, `${w.id} costs something`);
  for (const c of w.cost) assert.ok(itemRow(c.item) && c.count > 0, `${w.id} costs real items`);
  if (w.kind === 'barrier') assert.ok((w.hp ?? 0) > 0 && w.effects.length === 0);
  else assert.ok(w.charges > 0 && w.radius > 0 && w.every > 0 && w.effects.length > 0, `${w.id} fires`);
}
assert.ok(must(wardRow('trap'), "wardRow('trap')").effects.some(e => e.damage), 'the trap damages');
assert.ok(must(wardRow('ward'), "wardRow('ward')").effects.some(e => e.slow), 'the ward slows');
assert.equal(DEFENSE.bell, EVENING_START);
assert.equal(DEFENSE.start, NIGHT_START);
assert.ok(DEFENSE.end < DAY_END && DEFENSE.end > DEFENSE.start, 'the night is over before the mage would pass out');
{
  const w = newWorld(1);
  for (const [id, g] of Object.entries(GATES)) {
    assert.ok(canStand(town, g.x, g.y, { halfW: 9, halfD: 4 }), `a monster can stand at the ${id} gate`);
    assert.ok(Number.isFinite(distToInn(w, g.x, g.y)), `there is a way from the ${id} gate to the inn`);
  }
  // the raids: the small first one (day 4), then the others in turn (days 7, 10, 13), then round again harder
  assert.equal(raidOf(4), FIRST_RAID);
  assert.deepEqual([7, 10, 13].map(day => raidOf(day)), RAIDS);
  assert.equal(raidOf(7), raidOf(7), 'the same day always gives the same raid');
  assert.deepEqual([4, 7, 10, 13, 16].map(day => raidOf(day).id), ['first', 'deep', 'briar', 'dusk', 'deep']);
  assert.ok(new Set(RAIDS.map(r => r.id)).size === RAIDS.length && RAIDS.length >= 3, 'three raids or more, each with its own name');
  const count = (rows: WaveRow[]): number => rows.reduce((n, r) => n + r.count, 0);
  for (const day of [4, 7, 10, 13, 16]) {
    const rows = wavesOf(day), waves = waveCount(day);
    let last = 0;
    for (const row of rows) {
      assert.ok(MONSTERS.some(m => m.id === row.monster) && GATES[row.gate] && row.count > 0);
      assert.ok(row.at >= last, 'waves are listed in the order they arrive');
      last = row.at;
      assert.ok(DEFENSE.start + row.at < DEFENSE.end - 30, 'every group arrives with time left to fight it');
    }
    assert.deepEqual([...new Set(rows.map(r => r.wave))], Array.from({ length: waves }, (_, i) => i + 1));
    // decided (Wes, 2026-12-19): every wave comes in at several gates, not all from one side
    for (let wave = 1; wave <= waves; wave++) {
      const gates = new Set(rows.filter(r => r.wave === wave).map(r => r.gate));
      assert.ok(gates.size >= 2, `wave ${wave} of day ${day} comes in at ${gates.size} gate(s)`);
    }
    // decided (Wes, 2026-12-19): a boss leads every raid, the first included. One, alone, with the last wave
    const bosses = rows.filter(r => isBoss(r.monster));
    assert.equal(bosses.length, 1, `one boss on day ${day}`);
    assert.ok(must(bosses[0], 'the boss').count === 1 && must(bosses[0], 'the boss').wave === waves);
    assert.equal(bossOf(day), must(bosses[0], 'the boss').monster);
    assert.ok(castOf(day).includes(bossOf(day)) && castOf(day).length === new Set(rows.map(r => r.monster)).size);
    assert.ok(castOf(day).length >= 3, `the raid of day ${day} is of three kinds of monster or more`);
  }
  // decided (Wes, 2026-12-19): the beach's and the mine's monsters raid too, and the monsters made for the raids
  const raiders = new Set(RAIDS.flatMap(r => r.rows.map(w => w.monster)));
  for (const m of MONSTERS.filter(o => !o.own)) assert.ok(raiders.has(m.id), `${m.name} comes on some night`);
  // no two raids running bring the same monsters, and no raid can be met with one spell: its monsters are weak to three elements or more
  for (const [i, raid] of RAIDS.entries()) {
    const next = must(RAIDS[(i + 1) % RAIDS.length], 'the next raid');
    assert.notDeepEqual(new Set(raid.rows.map(r => r.monster)), new Set(next.rows.map(r => r.monster)));
    const weak = new Set(raid.rows.map(r => must(MONSTERS.find(m => m.id === r.monster), r.monster).weak));
    assert.ok(weak.size >= 3, `the ${raid.id} raid is weak to ${[...weak].join(', ')}`);
    for (const tag of weak) {
      const share = count(raid.rows.filter(r => must(MONSTERS.find(m => m.id === r.monster), r.monster).weak === tag)) / count(raid.rows);
      assert.ok(share < 0.6, `${tag} is not the answer to most of the ${raid.id} raid (${share.toFixed(2)})`);
    }
  }
  assert.ok(count(FIRST_RAID.rows) < count(must(RAIDS[0], 'a raid').rows) / 2, 'the first night is much the smaller');
  assert.ok((must(FIRST_RAID.rows.find(r => isBoss(r.monster)), 'the first boss').hp ?? 1) <= 0.5, 'and its boss is at half her health');
  // the second time round a raid is bigger: groups of two or more grow by one, and the boss's health by ROUND_BOSS_HP
  assert.ok(count(wavesOf(16)) > count(wavesOf(7)));
  assert.equal(must(wavesOf(16).find(r => isBoss(r.monster)), 'the boss').hp, 1 + ROUND_BOSS_HP);
}

// ---- unlocking: day 3 (the day before the first night) opens the defenses
{
  const w = fresh('calm; day 1; give thorn 5; give firewood 5; wait 2');
  assert.ok(w.time.day === 2 && !unlocked(w, DEFENSES_UNLOCK));
  assert.deepEqual(refusals(play(w, `${ON_SQUARE}; place trap`)), ['place:locked']);
  let events = play(w, 'day 1; wait 1');
  assert.ok(unlocked(w, DEFENSES_UNLOCK) && eventsOf(events, 'defenses-unlocked').length === 1);
  assert.equal(eventsOf(play(w, 'wait 5'), 'defenses-unlocked').length, 0, 'once');
}

// ---- placing: it costs its materials, goes down in front of the mage, and the rules can say no
{
  const w = fresh(`${STOCKED}; ${ON_SQUARE}`);
  const events = play(w, 'place trap');
  const placed = eventsOf(events, 'defense-placed');
  assert.equal(placed.length, 1);
  assert.equal(w.defense.placed.length, 1);
  // it snaps to the tile grid: a trap takes the 2 by 2 tiles below the one he stands on, lined up with the nearest tile edge
  assert.deepEqual([must(placed[0], 'placed[0]').x, must(placed[0], 'placed[0]').y], [Math.round(w.mage.x / 32) * 32, (Math.floor(w.mage.y / 32) + 2) * 32]);
  assert.deepEqual([must(placed[0], 'placed[0]').x % 32, must(placed[0], 'placed[0]').y % 32], [0, 0]);
  assert.equal(feetOf(must(wardRow('trap'), "wardRow('trap')")).halfW, 30);
  assert.equal(feetOf(must(wardRow('barrier'), "wardRow('barrier')")).halfW, 30, 'and so is a barrier');
  assert.equal(countItem(w.bag, 'trap'), 5, 'the one set down left the pack');
  assert.equal(countItem(w.bag, 'thorn'), 12, 'setting one down costs no materials: making it did');
  // the same spot twice, water, a wall, too far from town, an empty bag, something that is not a defense
  assert.deepEqual(refusals(play(w, 'place trap')), ['place:spot']);
  assert.deepEqual(refusals(play(w, 'tp 38 20.6; face s; place ward')), ['place:spot'], 'not in the pond');
  assert.deepEqual(refusals(play(w, 'tp 22.5 11.3; face n; place ward')), ['place:spot'], 'not inside the inn');
  assert.deepEqual(refusals(play(w, 'tp 22.5 12; face n; place barrier')), ['place:spot'], 'not across the inn\'s doorstep');
  assert.deepEqual(refusals(play(w, 'area forest; place trap')), ['place:far']);
  assert.deepEqual(refusals(play(w, `area town; ${ON_SQUARE}; place moat`)), ['place:unknown']);
  const poor = fresh(`calm; day 4; wait 1; ${ON_SQUARE}`);
  assert.deepEqual(refusals(play(poor, 'place barrier')), ['place:items']);
  assert.equal(placeRefusal(poor, 'barrier'), 'items');
  // no more than the limit
  for (let i = 0; w.defense.placed.length < DEFENSE.maxPlaced && i < 20; i++) play(w, `tp ${5 + i * 2.2} 16.4; face s; place ward`);
  assert.equal(w.defense.placed.length, DEFENSE.maxPlaced);
  assert.deepEqual(refusals(play(w, 'tp 26 18.5; face s; place trap')), ['place:full']);
}

// ---- making: the materials become the item, which goes in the pack and onto the hotbar
{
  const w = fresh('calm; day 1; give thorn 5; give firewood 5; wait 2');
  assert.deepEqual(refusals(play(w, 'make trap')), ['make:locked']);
  play(w, 'day 1; wait 1');
  const events = play(w, 'make trap; wait 1');
  assert.deepEqual(eventsOf(events, 'defense-made').map(e => e.ward), ['trap']);
  assert.deepEqual([countItem(w.bag, 'trap'), countItem(w.bag, 'thorn'), countItem(w.bag, 'firewood')], [1, 3, 4]);
  assert.deepEqual(w.bag.bar.slice(0, 2), ['staff', 'trap'], 'it takes the next slot of the hotbar');
  assert.deepEqual(refusals(play(w, 'make barrier')), ['make:items']);
  assert.deepEqual(refusals(play(w, 'make moat')), ['make:unknown']);
  // in hand, the action key sets it down; the last one gone, he takes his staff up again
  const set = play(w, `${ON_SQUARE}; hold trap; cast; wait 1`);
  assert.equal(eventsOf(set, 'defense-placed').length, 1);
  assert.equal(eventsOf(set, 'cast-start').length + eventsOf(set, 'spell-fizzled').length, 0, 'the action key did not cast');
  assert.equal(countItem(w.bag, 'trap'), 0);
  assert.deepEqual([w.bag.bar[1], heldItem(w)], [null, 'staff']);
}

// ---- taking one back: an unused one goes back in the pack
{
  const w = fresh(`${STOCKED}; ${ON_SQUARE}; place ward`);
  assert.equal(countItem(w.bag, 'ward'), 11);
  assert.deepEqual(refusals(play(w, 'tp 5 5; lift')), ['lift:far']);
  const events = play(w, `${ON_SQUARE}; lift`);
  assert.equal(eventsOf(events, 'defense-lifted')[0]?.refund, true);
  assert.equal(countItem(w.bag, 'ward'), 12);
  assert.equal(w.defense.placed.length, 0);
  // the use key picks one up too, when nothing else is in reach: defenses are ordinary items
  play(w, 'place ward');
  assert.equal(countItem(w.bag, 'ward'), 11);
  assert.equal(eventsOf(play(w, 'interact'), 'defense-lifted').length, 1);
  assert.deepEqual([countItem(w.bag, 'ward'), w.defense.placed.length], [12, 0]);
  assert.deepEqual(refusals(play(w, 'tp 5 5; interact')), [], 'and says nothing when none is near');
}

// ---- Old Fen's request: a defense by each gate
{
  const w = fresh(STOCKED);
  play(w, 'tp 43 12; face e; place trap');
  assert.deepEqual(w.requests.deeds, ['ward-east-gate']);
  play(w, 'tp 24 24; face s; place ward');
  assert.deepEqual(w.requests.deeds, ['ward-east-gate', 'ward-south-gate']);
}

// ---- the trap: a monster stepping on it is burned, with whoever stands close, three times and then it is gone
{
  const w = fresh(`${STOCKED}; ${ON_SQUARE}; place trap`);
  const p = must(w.defense.placed[0], 'w.defense.placed[0]');
  // (Caplings neither resist fire nor are weak to it; a Lantern Shade, which resists it, takes half: see below)
  const a = spawnMonster(w, 'town', 'capling', 'test:1', p.x + 4, p.y), near = spawnMonster(w, 'town', 'capling', 'test:2', p.x - 24, p.y);
  const shade = spawnMonster(w, 'town', 'lantern-shade', 'test:4', p.x + 4, p.y + 20), imp = spawnMonster(w, 'town', 'bramble-imp', 'test:5', p.x + 4, p.y - 20);
  const far = spawnMonster(w, 'town', 'capling', 'test:3', p.x + 80, p.y);
  let events = steps(w, 1);
  const dmg = must(must(must(wardRow('trap'), "wardRow('trap')").effects[0], "wardRow('trap').effects[0]").damage, "wardRow('trap').effects[0].damage");
  assert.equal(a.hp, a.maxHp - dmg);
  assert.equal(near.hp, near.maxHp - dmg, 'the burst reaches the monster beside it');
  assert.equal(far.hp, far.maxHp);
  // a trap's fire is fire: half to a monster that resists it, double to one that is weak to it
  assert.equal(shade.hp, shade.maxHp - dmg / 2);
  assert.equal(imp.hp, Math.max(0, imp.maxHp - dmg * 2));
  assert.equal(eventsOf(events, 'defense-fired').length, 1);
  assert.ok(eventsOf(events, 'hit').some(h => h.actor === 'test:1' && h.pause === 0), 'a trap\'s hit is read as a hit, and never pauses the game');
  assert.equal(w.mage.hp, w.mage.maxHp, 'it never hurts the mage standing next to it');
  events = steps(w, must(wardRow('trap'), "wardRow('trap')").every * 3);
  assert.equal(eventsOf(events, 'defense-fired').length, 2);
  assert.equal(eventsOf(events, 'defense-spent').length, 1);
  assert.equal(w.defense.placed.length, 0);
  assert.ok(!alive(a) || a.hp === a.maxHp - dmg * 3);
}

// ---- the ward: monsters near it walk slowly
{
  const run = (warded: boolean): number => {
    const w = fresh(`${STOCKED}; ${ON_SQUARE}${warded ? '; place ward' : ''}; tp 24 14; calm off`);
    const a = spawnMonster(w, 'town', 'lantern-shade', 'test:1', 24 * TILE - 40, 18.4 * TILE);
    must(w.monsters.brains['test:1'], "w.monsters.brains['test:1']").home = { x: a.x + 80, y: a.y };
    // it is away from home and nobody is near: it walks back, past the ward
    w.mage.x = 2 * TILE; w.mage.y = 26 * TILE;
    const x0 = a.x;
    const events = steps(w, 60);
    if (warded) assert.ok(eventsOf(events, 'actor-slowed').length > 0 && eventsOf(events, 'defense-fired').length > 0);
    return Math.abs(a.x - x0);
  };
  const free = run(false), slowed = run(true);
  assert.ok(slowed < free * (MONSTER.slowed + 0.1) && slowed > 0, `a warded monster covers ${slowed} px where a free one covers ${free}`);
}

// ---- the day of the night: no bed, a bell at six, and everyone is inside by dusk
{
  const w = fresh('calm; day 6; wait 1');
  assert.ok(nightAhead(w));
  assert.equal(minutesToNight(w), NIGHT_START - w.time.minutes);
  // the bed says no
  const events = play(w, 'area tower; tp 6.3 5.9; face e; sleep');
  assert.equal(eventsOf(events, 'day-ended').length, 0);
  assert.equal(w.time.day, 7);
  // watched from the square, they walk to the door and go in one by one
  play(w, 'area town; tp 24 20; clock 17:59');
  const bell = steps(w, 70);
  assert.equal(eventsOf(bell, 'bell-rang').length, 1);
  assert.ok(VILLAGERS.every(v => sheltering(w, v.id)));
  const walk = steps(w, 60 * 30);
  assert.equal(eventsOf([...bell, ...walk], 'villager-sheltered').length, VILLAGERS.length, 'all five reach the inn on foot well before dusk');
  assert.equal(w.defense.sheltered.length, VILLAGERS.length);
  assert.ok(VILLAGERS.every(v => villagerAlive(w, v.id)), 'being off the map is not being dead');
  assert.ok(w.time.minutes < NIGHT_START);
}
{
  // with the mage somewhere else they are simply inside
  const w = fresh('calm; day 6; area forest; clock 17:59; wait 70');
  assert.equal(w.defense.sheltered.length, VILLAGERS.length);
}

// ---- dusk: the mage is called to the square, the door gets its health bar, nobody leaves
{
  const w = fresh('calm; day 6; area forest; clock 20:59; wait 70');
  assert.equal(w.mage.area, 'town');
  assert.ok(nightOn(w) && fighting(w));
  assert.deepEqual(innHealth(w), { hp: DEFENSE.innHp, max: DEFENSE.innHp });
  const door = must(stateIn(w, 'town').actors.find(a => a.id === INN_DOOR.id), "stateIn(w, 'town').actors.find(a => a.id === INN_DOOR.id)");
  assert.ok(door && door.team === 'town');
  // the night's clock slows to the pace its waves were timed at
  const at = w.time.minutes;
  w.time.tick = 0;
  play(w, `wait ${NIGHT_STEPS_PER_MINUTE - 1}`);
  assert.deepEqual([w.time.minutes, w.time.tick], [at, NIGHT_STEPS_PER_MINUTE - 1]);
  play(w, 'wait 1');
  assert.deepEqual([w.time.minutes, w.time.tick], [at + 1, 0]);
  play(w, 'tp 47.8 12; walk e 30');
  assert.equal(w.mage.area, 'town', 'the roads out are shut');
}

// ---- every monster that raids finds its way from every gate to the inn's door: the big ones too (a boss walks on
// the same ground as the rest; only the body it is hit on is bigger)
for (const row of MONSTERS.filter(m => !m.own)) {
  assert.ok(row.boss === undefined || (row.boss.feet.halfW <= MONSTER_FEET.halfW && row.boss.feet.halfD <= MONSTER_FEET.halfD), `${row.name} fits the roads`);
  for (const [gate, g] of Object.entries(GATES)) {
    const w = fresh('calm; day 6; tp 4 26; calm off');
    w.mage.x = 2 * TILE; w.mage.y = 26 * TILE; // (out of everyone's sight)
    const here = stateIn(w, 'town').actors;
    for (let i = here.length - 1; i >= 0; i--) if (here[i]?.kind === 'villager') here.splice(i, 1); // (nobody about to turn aside for)
    const a = spawnMonster(w, 'town', row.id, 'night:1', g.x, g.y);
    const b = must(w.monsters.brains['night:1'], 'its brain');
    b.march = true; b.home = { x: INN_DOOR.x, y: INN_DOOR.y };
    let near = false;
    steps(w, Math.ceil(1500 / row.speed * 60 * 2.5), () => { near ||= Math.hypot(a.x - INN_DOOR.x, a.y - INN_DOOR.y) < 40; });
    assert.ok(near, `a ${row.name} from the ${gate} gate got to the door (it stands at ${Math.round(a.x)},${Math.round(a.y)}, ${a.state})`);
  }
}

// ---- nobody defends: the monsters walk in at several gates, break the door, and the night ends early
{
  const w = fresh('day 6; tp 4 26; clock 20:59; gold 100');
  must(stateIn(w, 'town').actors.find(a => a.id === 'wick'), "stateIn(w, 'town').actors.find(a => a.id === 'wick')").hp = 15;
  const events = steps(w, 12000, () => { if (w.defense.night) for (const a of nightMonsters(w)) assert.ok(canStand(town, a.x, a.y, a.feet), `${a.id} is on the ground`); });
  const gates = new Set(eventsOf(events, 'monster-arrived').map(e => e.gate));
  assert.ok(gates.size >= 3 && [...gates].every(g => GATES[g]), `they came in at ${[...gates].sort().join(', ')}`);
  const ended = eventsOf(events, 'night-ended');
  assert.equal(ended.length, 1);
  assert.equal(must(ended[0], 'ended[0]').result, 'lost');
  assert.deepEqual(must(ended[0], 'ended[0]').died, ['wick'], 'the one who was already hurt does not live through it');
  assert.equal(must(ended[0], 'ended[0]').hurt.length, VILLAGERS.length - 1);
  assert.equal(must(ended[0], 'ended[0]').lostGold, 25);
  assert.equal(w.progress.gold, 75);
  const day = eventsOf(events, 'day-ended');
  assert.equal(day.length, 1);
  assert.equal(must(day[0], 'day[0]').reason, 'overrun');
  assert.ok(must(day[0], 'day[0]').minutes < DEFENSE.end, 'the night ended early');
  assert.equal(w.time.day, 8);
  assert.equal(w.mage.area, HOME_AREA);
  assert.ok(!nightOn(w) && !nightAhead(w) && w.defense.last === 'lost');
  assert.ok(!villagerAlive(w, 'wick') && villagerAlive(w, 'maren'));
  assert.equal(stateIn(w, 'town').actors.filter(a => a.kind === 'villager').length, VILLAGERS.length - 1, 'the living are back in town');
  assert.ok(!stateIn(w, 'town').actors.some(a => a.id === INN_DOOR.id || a.id.startsWith('night:')), 'nothing of the night is left on the map');
  assert.ok(!Object.keys(w.monsters.brains).some(id => id.startsWith('night:')));
}

// ---- every monster beaten: the night is won as the last one falls, and the town pays
{
  const w = fresh('day 6; tp 4 26; clock 20:59');
  const waves: number[] = [];
  let killed = 0;
  const events = steps(w, 16000, () => {
    for (const a of nightMonsters(w)) if (a.t > 120 && alive(a)) { a.hp = 0; killed++; }
  });
  for (const e of eventsOf(events, 'wave-started')) waves.push(e.wave);
  assert.deepEqual(waves, [1, 2, 3, 4, 5]);
  const ended = must(eventsOf(events, 'night-ended')[0], "eventsOf(events, 'night-ended')[0]");
  assert.equal(ended.result, 'won');
  // everything the raid sent, and the imps its boss called if she got to call any
  const called = eventsOf(events, 'monster-called').reduce((n, e) => n + e.called.length, 0);
  assert.equal(ended.killed, wavesOf(7).reduce((n, r) => n + r.count, 0) + called);
  assert.equal(eventsOf(events, 'boss-arrived').length, 1);
  assert.equal(eventsOf(events, 'boss-fell').length, 1);
  assert.equal(killed, ended.killed);
  assert.equal(w.progress.gold, DEFENSE.reward.gold);
  assert.equal(w.progress.xp, DEFENSE.reward.xp);
  assert.ok(VILLAGERS.every(v => hearts(w, v.id) === 1), 'a heart with everyone who sheltered');
  assert.equal(must(eventsOf(events, 'day-ended')[0], "eventsOf(events, 'day-ended')[0]").reason, 'defended');
  assert.equal(must(eventsOf(events, 'day-ended')[0], "eventsOf(events, 'day-ended')[0]").gold, DEFENSE.reward.gold, 'the reward shows in the day\'s takings');
  assert.equal(w.time.day, 8);
  assert.equal(w.defense.last, 'won');
  assert.equal(stateIn(w, 'town').actors.filter(a => a.kind === 'villager').length, VILLAGERS.length);
}

// ---- nobody beaten but the inn still standing at the end: the clock waits for the boss, and once it has fallen the rest give up and run
{
  const w = fresh('day 6; tp 4 26; clock 20:59; wait 70');
  const door = must(stateIn(w, 'town').actors.find(a => a.id === INN_DOOR.id), "stateIn(w, 'town').actors.find(a => a.id === INN_DOOR.id)");
  const hold = (): void => { if (alive(door)) door.hp = door.maxHp; };
  // the whole night and a good while more: its boss still stands, so the night is not over and the clock sits at its last minute
  const early = steps(w, 16000, hold);
  assert.equal(eventsOf(early, 'boss-arrived').length, 1);
  assert.deepEqual([eventsOf(early, 'night-ended').length, eventsOf(early, 'monster-fled').length], [0, 0], 'a boss cannot be waited out');
  assert.ok(fighting(w) && clockHeld(w));
  assert.equal(w.time.minutes, DEFENSE.end - 1);
  const boss = must(bossActor(w), 'the boss');
  assert.ok(isBoss(boss.row) && boss.id === nightOf(w).boss);
  assert.equal(must(w.monsters.brains[boss.id], 'its brain').march, true);
  // the boss falls: the clock runs on, and at the night's end whoever is left runs
  boss.hp = 0;
  const events = steps(w, 400, hold);
  assert.equal(eventsOf(events, 'boss-fell').length, 1);
  assert.ok(bossActor(w) === null && !clockHeld(w));
  const ended = must(eventsOf(events, 'night-ended')[0], "eventsOf(events, 'night-ended')[0]");
  assert.equal(ended.result, 'won');
  assert.ok(eventsOf(events, 'monster-fled').length > 0);
  assert.equal(must(eventsOf(events, 'day-ended')[0], "eventsOf(events, 'day-ended')[0]").reason, 'defended');
  assert.ok(must(eventsOf(events, 'day-ended')[0], "eventsOf(events, 'day-ended')[0]").minutes < DAY_END, 'he does not pass out at the end of it');
}

// ---- a barrier: it rises at dusk, the way round it is longer, and monsters that meet it break it
{
  const w = fresh(`${STOCKED}; calm off`);
  // across the east road where it runs between the smithy's corner and the trees
  const east = must(GATES.east, 'GATES.east');
  const before = distToInn(w, east.x, east.y);
  // two side by side close the east road
  play(w, 'tp 41 11; face e; place barrier; tp 41 13; face e; place barrier; tp 4 26; day 2; clock 20:59; wait 70');
  const walls = stateIn(w, 'town').actors.filter(a => a.row === 'barrier');
  assert.equal(walls.length, 2, 'both barriers rose');
  assert.deepEqual(must(walls[0], 'walls[0]').feet, { halfW: 30, halfD: 30 });
  const after = distToInn(w, east.x, east.y);
  assert.ok(after > before + 30, `the way from the east gate got longer (${before} to ${after})`);
  assert.ok(Number.isFinite(after), 'and there still is one');
  // walking the way step by step always gets there
  let at = { x: east.x, y: east.y }, n = 0, through = false;
  for (; n < 400; n++) { const next = wayToInn(w, at.x, at.y); if (!next) break; through ||= next.barrier; at = next; }
  assert.ok(Math.hypot(at.x - DOORS.inn.x, at.y - DOORS.inn.y) < 24, 'following the field ends at the inn\'s door');
  assert.ok(through, 'with its road closed a monster goes through the barrier, not round it over the grass');
}

// ---- the roads: the raid keeps to them from every gate, and the arrows the player sees are the way it really walks
{
  /** Whether a point is on a road (dirt or cobbles), or within a few pixels of one at a bend. */
  const onRoad = (x: number, y: number): boolean => [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].some(([dx = 0, dy = 0]) => { const t = terrainAtPx(town, x + dx, y + dy); return t === 'dirt' || t === 'cobble'; });
  const gates = Object.keys(GATES), ways = raidWays(fresh('calm; day 6; wait 1'), gates);
  assert.deepEqual(ways.map(w => w.gate), gates);
  for (const { gate, points } of ways) {
    const from = must(GATES[gate], gate), end = must(points.at(-1), 'its end');
    assert.deepEqual(points[0], { x: from.x, y: from.y });
    assert.ok(Math.hypot(end.x - DOORS.inn.x, end.y - DOORS.inn.y) < 24, `the way from the ${gate} gate ends at the inn's door`);
    for (const p of points) assert.ok(onRoad(p.x, p.y), `the way from the ${gate} gate is off the road at ${Math.round(p.x)},${Math.round(p.y)}`);
  }
  const off = (p: { x: number; y: number }, way: typeof ways[number]): number => Math.min(...way.points.map(q => Math.hypot(p.x - q.x, p.y - q.y)));
  for (const way of ways) {
    const w = fresh('calm; day 6; tp 4 26; calm off');
    const from = must(GATES[way.gate], way.gate), here = stateIn(w, 'town').actors;
    for (let i = here.length - 1; i >= 0; i--) if (here[i]?.kind === 'villager') here.splice(i, 1);
    const a = spawnMonster(w, 'town', 'bramble-imp', 'night:1', from.x, from.y);
    must(w.monsters.brains['night:1'], 'its brain').march = true;
    let far = 0;
    steps(w, 1800, () => { far = Math.max(far, off(a, way)); });
    assert.ok(far < 12, `a monster from the ${way.gate} gate walks the way shown (it strayed ${far.toFixed(1)} pixels)`);
    assert.ok(Math.hypot(a.x - DOORS.inn.x, a.y - DOORS.inn.y) < 60, 'and gets to the inn');
  }
  // one barrier on the road leaves room beside it: the way bends round it, still on the road, before it has even risen
  const w = fresh(`${STOCKED}; tp 31 14; face e; place barrier`), p = must(w.defense.placed[0], 'the barrier');
  const bent = must(raidWays(w, ['east'])[0], 'the way from the east');
  assert.ok(bent.points.every(q => onRoad(q.x, q.y) && !(Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 30)), 'round the barrier, by the road');
  assert.ok(Math.abs(p.x - 33 * TILE) <= TILE && ways.some(o => o.gate === 'east' && off(p, o) < 30), '(it stands in the way there was)');
}
{
  // a monster walled in on every side breaks out: the wall is hit until it falls
  const w = fresh(`${STOCKED}; calm off; day 2; tp 4 26; clock 20:59; wait 70`);
  const g = { x: 12 * TILE, y: 18.5 * TILE };
  for (const [dx, dy] of [[0, -64], [0, 64], [-64, 0], [64, 0], [-64, -64], [64, -64], [-64, 64], [64, 64]] as const) {
    w.defense.placed.push({ id: `ward:t${dx}${dy}`, ward: 'barrier', x: g.x + dx, y: g.y + dy, charges: 0, cd: 0 });
  }
  // the next step of a night in progress does not raise new ones, so raise them the way dusk does: through a save and a new dusk
  w.defense.night = null; stateIn(w, 'town').actors = stateIn(w, 'town').actors.filter(a => a.id !== INN_DOOR.id); w.time.minutes = NIGHT_START - 1; w.time.tick = STEPS_PER_MINUTE - 1;
  steps(w, 2);
  assert.equal(stateIn(w, 'town').actors.filter(a => a.row.startsWith('barrier')).length, 8);
  const a = spawnMonster(w, 'town', 'bramble-imp', 'night:cage', g.x, g.y);
  must(w.monsters.brains[a.id], 'w.monsters.brains[a.id]').march = true;
  must(w.monsters.brains[a.id], 'w.monsters.brains[a.id]').home = { ...DOORS.inn };
  nightOf(w).out.push(a.id);
  const events = steps(w, 2400);
  // (a strike that lands between two walls wears both down, so more than one may fall)
  const broken = eventsOf(events, 'barrier-broken').length;
  assert.ok(broken >= 1 && broken <= 4, `it broke its way out, not every wall (${broken})`);
  assert.equal(w.defense.placed.filter(p => p.ward === 'barrier').length, 8 - broken);
  assert.ok(eventsOf(events, 'actor-hurt').some(e => e.actor === INN_DOOR.id && e.source === a.id), 'and went on to the inn');
}

// ---- a barrier is a wall to both sides' eyes, and only to the other side's shots
{
  // one barrier raised on the square on the night, the mage just west of it and a shade just east
  const w = fresh(`${STOCKED}; calm off; day 2; tp 4 26; clock 20:59; wait 70`);
  const g = { x: 24 * TILE, y: 18.5 * TILE };
  w.defense.placed.push({ id: 'ward:sight', ward: 'barrier', x: g.x, y: g.y, charges: 0, cd: 0 });
  w.defense.night = null; stateIn(w, 'town').actors = stateIn(w, 'town').actors.filter(a => a.id !== INN_DOOR.id); w.time.minutes = NIGHT_START - 1; w.time.tick = STEPS_PER_MINUTE - 1;
  steps(w, 2);
  const wall = must(stateIn(w, 'town').actors.find(a => a.row === 'barrier'), "stateIn(w, 'town').actors.find(a => a.row === 'barrier')");
  assert.ok(wall && alive(wall), 'the barrier rose');
  assert.ok(crosses({ x: g.x - 40, y: g.y }, { x: g.x + 40, y: g.y }, wall), 'a line through the wall crosses it');
  assert.ok(crosses({ x: g.x - 40, y: g.y - 20 }, { x: g.x + 40, y: g.y + 20 }, wall), 'so does a slanted one');
  assert.ok(!crosses({ x: g.x - 40, y: g.y - 40 }, { x: g.x + 40, y: g.y - 40 }, wall), 'a line past its side does not');
  assert.ok(!crosses({ x: g.x - 80, y: g.y }, { x: g.x - 40, y: g.y }, wall), 'nor one that stops short of it');
  assert.ok(!crosses({ x: g.x - 40, y: g.y + 31 }, { x: g.x - 40, y: g.y - 31 }, wall), 'nor one along its edge');
  const shade = spawnMonster(w, 'town', 'lantern-shade', 'night:sight', g.x + 40, g.y);
  const brain = must(w.monsters.brains[shade.id], 'w.monsters.brains[shade.id]');
  brain.march = true; brain.home = { ...DOORS.inn };
  nightOf(w).out.push(shade.id);
  w.mage.x = g.x - 38; w.mage.y = g.y;
  const row = must(MONSTERS.find(m => m.id === 'lantern-shade'), "MONSTERS.find(m => m.id === 'lantern-shade')");
  assert.ok(Math.hypot(w.mage.x - shade.x, w.mage.y - shade.y) < row.notice * DEFENSE.notice, 'he is near enough to be noticed');
  const behind = marchOn(w, shade, row, false);
  assert.ok(behind && !('foe' in behind && behind.foe === w.mage), 'a monster of the night does not turn aside for someone behind a barrier');
  // the same two with the mage stepped out past the wall's end: now it sees him
  w.mage.y = g.y + 44; shade.y = g.y + 44;
  const open = marchOn(w, shade, row, false);
  assert.ok(open && 'foe' in open && open.foe === w.mage, 'past the end of the wall it goes for him');
  shade.y = g.y; w.mage.y = g.y;
  // it never stands against the wall staring at him: it keeps to its road, which here (hard against the wall) means breaking it
  const start = distToInn(w, shade.x, shade.y);
  steps(w, 240, () => assert.notEqual(brain.target, w.mage.id, 'never after him through the wall'));
  assert.ok(wall.hp < wall.maxHp || distToInn(w, shade.x, shade.y) < start - 20, 'it got on with the wall or the road');

  // his fireball flies over his own barrier and lands on the shade behind it
  w.monsters.calm = true;
  w.mage.x = g.x - 38; w.mage.y = g.y;
  shade.x = g.x + 40; shade.y = g.y; // (it has walked on since)
  const hp = wall.hp;
  const events = play(w, 'hold staff; face east; rune 1; cast; wait 90');
  assert.deepEqual(eventsOf(events, 'actor-hurt').filter(e => e.source === w.mage.id).map(e => e.actor), [shade.id], 'the shot went over the wall to the shade');
  assert.equal(wall.hp, hp, 'and the wall took nothing');
}

// ---- the shield over the inn, as strong as the stones that were charged: the monsters strike it before the door, it stings
// them back, and once it breaks the night goes on as it would have
{
  const w = fresh('calm off; light 4; day 6; area town; tp 4 26; clock 20:59; wait 70');
  const shield = must(innShield(w), 'the shield');
  assert.equal(shield.hp, 4 * DEFENSE.shieldPerStone);
  assert.ok(!isBarrier(shield) && shield.feet.round === true);
  assert.ok(feetDist(INN_DOOR, shield) === 0 && feetDist({ x: shield.x + DEFENSE.shieldRadius + 10, y: shield.y }, shield) === 10);
  assert.ok(crosses({ x: 0, y: shield.y }, DOORS.inn, shield) && !crosses({ x: 0, y: 0 }, { x: 0, y: 900 }, shield));
  // the town's side walks through it, a monster does not
  const road = town, at = { x: shield.x, y: shield.y + DEFENSE.shieldRadius };
  assert.ok(canStand(road, at.x, at.y, w.mage.feet, [shield], w.mage));
  const events: GameEvent[] = [];
  let inside = 0;
  for (let i = 0; i < 16000 && innShield(w); i++) {
    events.push(...steps(w, 1));
    if (innShield(w)) inside += stateIn(w, 'town').actors.filter(a => a.kind === 'monster' && alive(a) && Math.hypot(a.x - shield.x, a.y - shield.y) < DEFENSE.shieldRadius - 8).length;
  }
  events.push(...steps(w, 1));
  assert.equal(inside, 0, 'nothing gets in while it stands');
  assert.equal(eventsOf(events, 'shield-broken').length, 1, 'with nobody fighting it breaks');
  assert.equal(must(innHealth(w), 'the inn').hp, DEFENSE.innHp, 'and until then the door is not touched');
  assert.deepEqual(shieldHealth(w), { hp: 0, max: 4 * DEFENSE.shieldPerStone });
  const blows = eventsOf(events, 'actor-hurt');
  assert.ok(blows.some(e => e.source === shield.id && e.actor.startsWith('night:')), 'it stings back');
  for (const b of blows.filter(e => e.actor === shield.id)) assert.ok(Math.abs(Math.hypot(b.x - shield.x, b.y - shield.y) - DEFENSE.shieldRadius) < 12, 'a blow shows on its skin');
  assert.ok(eventsOf(steps(w, 3000), 'actor-hurt').some(e => e.actor === INN_DOOR.id), 'then they go for the door');
  // a save in the middle of it plays on the same
  const again = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(steps(again, 300), steps(w, 300));
}
{
  // nothing charged, nothing raised
  const w = fresh('calm off; light 0; day 3; area town; tp 4 26; clock 20:59; wait 70');
  assert.deepEqual([innShield(w), shieldHealth(w)], [null, null]);
}

// ---- knocked out on the night: the night is lost, as if the door had fallen, and he wakes the morning after
{
  const w = fresh('calm; day 6; tp 30 20; clock 20:59; wait 70; gold 100');
  assert.ok(fighting(w));
  w.mage.hp = 0;
  const first = steps(w, 3);
  assert.ok(isDown(w));
  const ended = eventsOf(first, 'night-ended');
  assert.equal(ended.length, 1);
  assert.equal(must(ended[0], 'ended[0]').result, 'lost');
  assert.equal(must(ended[0], 'ended[0]').innHp, 0);
  assert.equal(must(ended[0], 'ended[0]').lostGold, 25);
  assert.equal(must(ended[0], 'ended[0]').hurt.length, VILLAGERS.length, 'everyone inside is hurt');
  const rest = steps(w, DEFENSE.after + 20);
  const day = eventsOf(rest, 'day-ended');
  assert.equal(day.length, 1);
  assert.equal(must(day[0], 'day[0]').reason, 'overrun');
  assert.ok(!isDown(w), 'he is up in the morning');
  assert.equal(w.mage.hp, w.mage.maxHp);
  assert.equal(w.mage.area, HOME_AREA);
  assert.equal(w.defense.last, 'lost');
}

// ---- a save in the middle of the night loads back and plays on the same
{
  const a = fresh('day 6; tp 4 26; clock 20:59; wait 3200', 9);
  assert.ok(fighting(a) && nightMonsters(a).length > 0);
  const b = must(loadSave(saveText(a)), 'loadSave(saveText(a))');
  assert.ok(b);
  steps(a, 4000); steps(b, 4000);
  assert.deepEqual(b, a);
}

// ---- the bag's Craft tab: there from day 3, C switches to it, pick one and making it is asked for; it says why not
{
  const w = fresh(`${STOCKED}; ${ON_SQUARE}`);
  const asked: unknown[] = [];
  const o = new BagOverlay(w, act => asked.push(act));
  assert.ok(o.canCraft() && o.tab === 'pack');
  assert.equal(o.update({ ...NO_UI, tab: true }), undefined);
  assert.equal(o.tab, 'craft');
  assert.equal(o.update({ ...NO_UI, down: true }), undefined);
  assert.equal(o.update({ ...NO_UI, confirm: true }), undefined, 'making leaves the screen open, to make another');
  assert.deepEqual(asked, [{ kind: 'make', ward: must(WARDS[1], 'WARDS[1]').id }]);
  assert.equal(o.update({ ...NO_UI, tab: true }), undefined);
  assert.equal(o.tab, 'pack', 'and C goes back to the pack');
  const poor = fresh(`calm; day 4; wait 1; ${ON_SQUARE}`);
  let more = 0;
  const o2 = new BagOverlay(poor, () => { more++; }, 'craft');
  assert.equal(o2.tab, 'craft', 'the craft key opens the bag on that tab');
  assert.equal(o2.update({ ...NO_UI, confirm: true }), undefined, 'it says why when it cannot be made');
  assert.equal(more, 0);
  assert.equal(o2.update({ ...NO_UI, cancel: true }), 'close');
  // before day 5 there is nothing to make, and no tab
  const early = new BagOverlay(fresh('calm; wait 1'), () => {}, 'craft');
  assert.ok(!early.canCraft() && early.tab === 'pack');
  early.update({ ...NO_UI, tab: true });
  assert.equal(early.tab, 'pack');
}

// ---- the signs of the night: a page on waking, the scout the first time he is in town, the gate again at the bell; each once, kept by a save
{
  const omens = (events: GameEvent[]): string[] => eventsOf(events, 'night-omen').map(e => `${e.omen}:${e.night}`);
  const w = fresh('calm; day 2; area tower; wait 1');
  assert.deepEqual(omens(play(w, 'wait 30')), [], 'day 3 is no defense day');
  assert.deepEqual(omens(play(w, 'day 1; wait 1')), ['morning:1'], 'day 4 is the first night\'s');
  assert.deepEqual(omens(play(w, 'wait 30')), [], 'nothing more while he is at home');
  assert.deepEqual(omens(play(w, 'area town; wait 2')), ['scout:1']);
  assert.deepEqual(omens(play(w, 'wait 30; area forest; wait 2; area town; wait 2')), [], 'once');
  const saved = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(saved.defense.omens, { day: 4, shown: ['morning', 'scout'] });
  assert.deepEqual(omens(play(saved, 'wait 5')), [], 'a loaded game does not show them again');
  assert.deepEqual(omens(play(w, 'clock 17:59; wait 70')), ['dusk:1'], 'as the bell rings');
  assert.deepEqual(omens(play(w, 'wait 200')), []);
  // away from the town at the bell, there is no gate to look at
  const away = fresh('calm; day 6; area forest; wait 2; clock 17:59; wait 70');
  assert.deepEqual(away.defense.omens, { day: 7, shown: ['morning'] });
  assert.deepEqual(omens(play(away, 'area town; wait 2')), ['dusk:2'], 'the scout\'s moment is past: it is the gate at dusk he sees');
  // a save from before the signs existed is given the slot
  const old = parseObj(saveText(w));
  delete obj(old, 'world.defense').omens;
  assert.deepEqual(must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))').defense.omens, { day: 0, shown: [] });
}

// ---- a rest until dusk: on a defense day the bed will not take him for the night, but he can lie down until the bell
{
  const TO_BED = 'area tower; tp 5.6 5.4; face e';
  const w = fresh(`calm; day 3; wait 1; mana 10; ${TO_BED}`);
  assert.ok(canRest(w));
  w.mage.hp = 40;
  const events = steps(w, 0);
  events.push(...stepWorld(w, { ...IDLE, rest: true }));
  assert.deepEqual(eventsOf(events, 'rested').map(e => [e.from, e.minutes]), [[360, EVENING_START]]);
  assert.deepEqual([w.time.day, w.time.minutes, w.mage.hp, w.mage.mana], [4, EVENING_START, w.mage.maxHp, w.mage.maxMana], 'the same day, at six, rested');
  assert.equal(eventsOf(events, 'day-ended').length, 0);
  assert.ok(!canRest(w), 'not twice: it is evening');
  assert.equal(eventsOf(stepWorld(w, { ...IDLE, rest: true }), 'rested').length, 0);
  assert.equal(eventsOf(events, 'bell-rang').length, 1, 'and the bell rings as he gets up');
  // not on an ordinary day, and not away from the bed
  const plain = fresh(`calm; day 2; wait 1; ${TO_BED}`);
  assert.ok(!canRest(plain));
  assert.equal(eventsOf(stepWorld(plain, { ...IDLE, rest: true }), 'rested').length, 0);
  const far = fresh('calm; day 3; wait 1; area town');
  assert.ok(!canRest(far));
  assert.equal(far.time.minutes, eventsOf(stepWorld(far, { ...IDLE, rest: true }), 'rested').length + far.time.minutes);
}

// ---- a mud moat: an earth spell on a frost ward's ground makes mud, and monsters walking in it are Muddy
{
  const w = fresh(`${STOCKED}; ${ON_SQUARE}; place ward; tp 18 17.5; face s; place trap`);
  const ward = must(w.defense.placed.find(p => p.ward === 'ward'), 'the frost ward');
  const trap = must(w.defense.placed.find(p => p.ward === 'trap'), 'the trap');
  assert.ok(muddies(ward) && !muddies(trap), 'only the frost ward keeps its ground wet');
  // earth sprayed onto the trap's ground does nothing to it
  w.mage.x = trap.x; w.mage.y = trap.y - 30; w.mage.dir = 'south';
  let events = play(w, 'rune 3; cast; wait 60');
  assert.equal(eventsOf(events, 'moat-made').length, 0, 'a trap has no moat');
  // a water spray on the ward's ground makes no mud either
  w.mage.x = ward.x; w.mage.y = ward.y - 30; w.mage.dir = 'south'; w.mage.mana = w.mage.maxMana;
  events = play(w, 'rune 2; cast; wait 60');
  assert.equal(eventsOf(events, 'moat-made').length, 0, 'water is not earth');
  // earth on it: mud
  w.mage.mana = w.mage.maxMana;
  events = play(w, 'rune 3; cast; wait 1');
  for (let i = 0; i < 60 && !eventsOf(events, 'moat-made').length; i++) events.push(...stepWorld(w, { ...IDLE }));
  assert.deepEqual(eventsOf(events, 'moat-made').map(e => [e.id, e.longer]), [[ward.id, false]], 'earth churned the ward\'s ground');
  assert.ok(mudOf(ward) > MOAT.steps - 80, 'and the mud is fresh');
  // the mud keeps across a save
  const again = loadSave(saveText(w));
  assert.equal(mudOf(must(again?.defense.placed.find(p => p.id === ward.id), 'the saved ward')), mudOf(ward));
  // a monster walking in it is Muddy (and slow); one outside it is not
  play(w, 'calm off');
  w.mage.x = 4 * TILE; w.mage.y = 26 * TILE;
  const inMud = spawnMonster(w, 'town', 'capling', 'test:mud', ward.x + 44, ward.y);
  const dry = spawnMonster(w, 'town', 'capling', 'test:dry', ward.x + 120, ward.y);
  events = steps(w, MOAT.every + 1);
  assert.equal(stateOf(w, inMud.id), 'muddy', 'in the mud: Muddy');
  assert.equal(stateOf(w, dry.id), null, 'outside it: not');
  assert.ok(eventsOf(events, 'reaction').some(e => e.reaction === 'muddied' && e.actor === inMud.id && e.source === ward.id));
  // standing in it keeps it Muddy past the state's own length
  steps(w, STATE_STEPS.muddy + MOAT.every);
  assert.ok(Math.hypot(inMud.x - ward.x, inMud.y - ward.y) <= MOAT.reach, 'it stayed in the mud');
  assert.equal(stateOf(w, inMud.id), 'muddy', 'still Muddy while it stands in the mud');
  // the mud dries on its own, once
  events = steps(w, mudOf(ward) + 1);
  assert.equal(eventsOf(events, 'moat-dried').length, 1, 'the mud dried');
  assert.equal(mudOf(ward), 0);
  assert.equal(ward.mud, undefined, 'and leaves nothing saved behind');
}

// ---- a wall spell stands in the march's way like a barrier
{
  const w = fresh(`${STOCKED}; calm off; day 2; tp 4 26; clock 20:59; wait 70`);
  assert.ok(fighting(w), 'the night is on');
  const g = { x: 24 * TILE, y: 18.5 * TILE };
  // the mage raises an earth wall north-south just east of him
  const reach = must(spellFor(['earth'], 'wall'), 'an earth wall').shape;
  w.mage.x = g.x - (reach.kind === 'wall' ? reach.dist : 0); w.mage.y = g.y; w.mage.dir = 'east'; w.mage.mana = w.mage.maxMana;
  w.monsters.calm = true;
  const events = play(w, 'rune 3; shape wall; cast; wait 1');
  for (let i = 0; i < 60 && !eventsOf(events, 'wall-raised').length; i++) events.push(...stepWorld(w, { ...IDLE }));
  const raisedWall = must(eventsOf(events, 'wall-raised')[0], 'the wall went up');
  assert.ok(raisedWall.pillars.length >= 3, 'a row of pillars');
  const pillars = stateIn(w, 'town').actors.filter(a => raisedWall.pillars.some(p => p.id === a.id));
  // the march's field counts them: a monster on the far side keeps to its road and does not come for him through them
  const shade = spawnMonster(w, 'town', 'lantern-shade', 'night:wallsight', g.x + 24, g.y);
  const brain = must(w.monsters.brains[shade.id], 'w.monsters.brains[shade.id]');
  brain.march = true; brain.home = { ...DOORS.inn };
  nightOf(w).out.push(shade.id);
  const row = must(MONSTERS.find(m => m.id === 'lantern-shade'), 'the shade row');
  const behind = marchOn(w, shade, row, false);
  assert.ok(behind && !('foe' in behind && behind.foe === w.mage), 'a monster of the night does not turn aside for someone behind his wall');
  // once the wall is down, nothing stands between them
  for (const p of pillars) p.hp = 0;
  stateIn(w, 'town').actors = stateIn(w, 'town').actors.filter(alive);
  const open = marchOn(w, shade, row, false);
  assert.ok(open && 'foe' in open && open.foe === w.mage, 'with the wall gone it goes for him');
}

// ---- down in the mine: a defense stands there too, a dome is up at once, and what is not used comes back with him
{
  const w = newWorld(1);
  play(w, 'teach; day 3; wait 2; floor 2; wait 1; give trap 2; give barrier 1; give ward 1');
  const state = stateIn(w, 'mine');
  state.actors = [];
  const spot = (['n', 'e', 's', 'w'] as const).find(f => { play(w, `face ${f}`); return placeRefusal(w, 'barrier') === null; });
  assert.ok(spot, 'there is room by the ladder');
  const home = { x: w.mage.x, y: w.mage.y };
  const set = play(w, 'place barrier; wait 1');
  assert.equal(eventsOf(set, 'barrier-raised').length, 1);
  const dome = must(state.actors.find(a => isBarrier(a)), 'the dome');
  // it can be taken back while it stands, whole
  assert.deepEqual(eventsOf(play(w, `walk ${spot} 20; lift`), 'defense-lifted').map(e => e.refund), [true]);
  assert.ok(!state.actors.includes(dome) && !stateIn(w, 'mine').actors.some(isBarrier));
  assert.equal(countItem(w.bag, 'barrier'), 1);
  // broken through, it is gone for good
  play(w, `tp ${home.x / 32} ${home.y / 32}; face ${spot}; place barrier; wait 1`);
  must(stateIn(w, 'mine').actors.find(isBarrier), 'the dome again').hp = 0;
  assert.equal(eventsOf(play(w, 'wait 2'), 'barrier-broken').length, 1);
  assert.equal(w.defense.placed.length, 0);
  assert.ok(!stateIn(w, 'mine').actors.some(isBarrier));
  // a trap goes off under a monster there
  play(w, `face ${spot}; place trap; wait 1`);
  const trap = must(w.defense.placed[0], 'the trap');
  assert.equal(trap.area, 'mine');
  const fired = play(w, `monster rubble-mite ${trap.x / 32} ${trap.y / 32}; wait 3`);
  assert.equal(eventsOf(fired, 'defense-fired').length, 1);
  // that one is used, so only the whole one comes back as he goes on; the town's stay where they are
  stateIn(w, 'mine').actors = [];
  w.defense.placed.push({ id: 'ward:town', ward: 'trap', x: 224, y: 576, charges: 3, cd: 0 }, { ...trap, id: 'ward:whole', charges: 3, x: trap.x + 200 });
  const had = countItem(w.bag, 'trap');
  play(w, 'area mountain; wait 2');
  assert.deepEqual(w.defense.placed.map(p => p.id), ['ward:town']);
  assert.equal(countItem(w.bag, 'trap'), had + 1);
  // and nowhere else
  assert.equal(placeRefusal(w, 'trap'), 'far');
}
console.log('defense ok');
