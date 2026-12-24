// The story: the guided arrival on day 1, the beats of the days after, the town's name, and what a save keeps of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { describe } from '../src/dev/ascii';
import { WALKER_FEET } from '../src/game/actors';
import { canStand, TILE } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { RUNES } from '../src/game/data/runes';
import { ARRIVE_MINUTES, beatRow, CARDS, DAYS, DEFAULT_MAGE, DEFAULT_TOWN, INTRO, LESSONS, LINES, NAME_MAX, PATHS, TOWN_NAMES } from '../src/game/data/story';
import { requestRow } from '../src/game/data/requests';
import { villagerRow } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { runeKnown, runeSlots } from '../src/game/runes';
import { loadSave, saveText } from '../src/game/save';
import { fill, line, withTown } from '../src/game/script';
import { cleanName, inIntro, LEAD, mageName, objective, told, townName, wayTo } from '../src/game/story';
import { leading } from '../src/game/villagers';
import { HOME_AREA } from '../src/game/time';
import { newGame, newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

const actor = (w: World, id: string) => must(stateIn(w, 'town').actors.find(a => a.id === id), "stateIn(w, 'town').actors.find(a => a.id === id)");
const beats = (events: GameEvent[]): string[] => eventsOf(events, 'story-beat').map(e => e.beat);
const talks = (events: GameEvent[]): string[] => eventsOf(events, 'talk').map(e => e.villager);
/** Stand just below a villager's day spot, facing them. */
const SPOT: Record<string, string> = { wick: 'tp 20.1 17.1', tobin: 'tp 7.5 23.1', maren: 'tp 21.3 13', fen: 'tp 25.4 13.8', isolde: 'tp 34.66 10.66' };
/** Just south of Isolde's boulder, facing it. */
const BOULDER_SPOT = 'tp 37.6 13.4; face n';
/** Tobin's field, in two spells, and Maren's washing. */
const WATER_FIELD = 'tp 5.4 21.6; face e; mana 100; rune 2; cast; wait 90; tp 5.4 23.4; face e; rune 2; cast; wait 90', DRY_WASHING = 'tp 17.2 11; face n; rune 4; cast; wait 90';
/** A lesson's goals beside its own: before its villager has asked, and once it is done. */
const goals = (beat: string) => must(LESSONS.find(l => l.beat === beat), `the lesson ${beat}`);
const talkTo = (id: string): string => `${SPOT[id]}; face n; interact; wait 1`;

/** Walk just behind Wick (he heads west) until the story moves on from following him (or he takes far too long). */
function followWick(w: World): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < 2400 && w.story.beat === 'follow-wick'; n++) {
    const wick = actor(w, 'wick'), dx = wick.x + 34 - w.mage.x, dy = wick.y - w.mage.y;
    events.push(...stepWorld(w, { ...IDLE, x: Math.abs(dx) > 6 ? Math.sign(dx) : 0, y: Math.abs(dy) > 6 ? Math.sign(dy) : 0 }));
  }
  return events;
}

// --- the table -----------------------------------------------------------------------------------------------

// every beat has its own id and a line short enough for the top of a narrow screen
{
  const all = [...INTRO, ...Object.values(DAYS).flat()];
  // the same beat on two days (set a defense, the night) is the same row
  assert.equal(new Set(all.map(b => b.id)).size, new Set(all).size, 'beat ids are unique');
  for (const b of all) {
    assert.ok(b.goal.length <= 40 && (b.hint ?? '').length <= 44, `${b.id}: its lines fit the top of the screen`);
    assert.equal(beatRow(b.id), b);
    if (b.aim && 'villager' in b.aim) assert.ok(villagerRow(b.aim.villager), `${b.id} points at a villager who exists`);
    else if (b.aim) {
      const aim = b.aim;
      assert.ok(AREAS[aim.area], `${b.id} points at an area that exists`);
      if (aim.prop) assert.ok(areaOf(aim.area).props.some(p => p.id === aim.prop), `${b.id} points at a prop that exists`);
    }
  }
  for (const day of Object.keys(DAYS)) assert.ok(Number(day) >= 2 && Number(day) <= 7, 'the later beats belong to days 2 to 7');
  for (const [key, lines] of Object.entries(LINES)) for (const l of lines) assert.ok(l.length > 0 && l.split('{town}').join('M'.repeat(NAME_MAX)).length <= 190, `${key}: "${l}" fits the talk box`);
  for (const lines of Object.values(CARDS)) assert.ok(lines.length >= 1 && lines.every(l => l.length <= 110));
  assert.equal(TOWN_NAMES[0], DEFAULT_TOWN);
  for (const n of TOWN_NAMES) assert.equal(cleanName(n), n, `${n} is a name the town can carry`);
}

// the paths villagers lead along: every leg is clear all the way, and each joins its villager's own route
for (const [id, path] of Object.entries(PATHS)) {
  const row = must(villagerRow(path.villager), 'villagerRow(path.villager)'), feet = { halfW: 9, halfD: 4 };
  for (let i = 1; i < path.points.length; i++) {
    const a = must(path.points[i - 1], 'path.points[i - 1]'), b = must(path.points[i], 'path.points[i]'), n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      assert.ok(canStand(areaOf(row.area), x, y, feet), `${id}: leg ${i} is blocked at tile ${(x / TILE).toFixed(1)}, ${(y / TILE).toFixed(1)}`);
      // and the mage, who is wider, can walk beside it
      assert.ok(canStand(areaOf(row.area), x, y, WALKER_FEET), `${id}: leg ${i} is too narrow for the mage at tile ${(x / TILE).toFixed(1)}, ${(y / TILE).toFixed(1)}`);
    }
  }
}
assert.deepEqual(must(PATHS.welcome, 'PATHS.welcome').points.at(-1), must(villagerRow('maren'), "villagerRow('maren')").route[0], 'Maren ends her walk on her day spot');
assert.deepEqual(must(PATHS.lane, 'PATHS.lane').points[0], must(villagerRow('wick'), "villagerRow('wick')").route[0], 'Wick starts and ends his on his');
// by evening he may be anywhere on his own route when Maren sends him: the way from there onto the lane is clear too
{
  const [day, door] = must(villagerRow('wick'), "villagerRow('wick')").route, onto = must(must(PATHS.lane, 'PATHS.lane').points[1], 'PATHS.lane.points[1]');
  const from = must(day, 'his day spot'), to = must(door, 'his evening spot');
  for (let i = 0; i <= 20; i++) for (let k = 0; k <= 40; k++) {
    const sx = from.x + (to.x - from.x) * i / 20, sy = from.y + (to.y - from.y) * i / 20;
    assert.ok(canStand(areaOf('town'), sx + (onto.x - sx) * k / 40, sy + (onto.y - sy) * k / 40, WALKER_FEET), `Wick can walk onto the lane from ${(sx / TILE).toFixed(1)}, ${(sy / TILE).toFixed(1)}`);
  }
}

// names: letters and a few marks, a capital first, a sensible length
assert.equal(cleanName('  willow  mere '), 'Willow mere');
assert.equal(cleanName('x'), null);
assert.equal(cleanName('1234 !!'), null);
assert.equal(cleanName('St. Ives-on-Sea, by the bay'), 'St Ives-on-Sea');
assert.equal(cleanName("o'brien <b>"), "O'brien b");

// --- a plain world has no story -------------------------------------------------------------------------------

{
  const w = newWorld(3);
  assert.ok(!w.story.guided && w.story.named && !inIntro(w));
  assert.equal(townName(w), DEFAULT_TOWN);
  assert.equal(objective(w), null);
  assert.ok(RUNES.every(r => runeKnown(w, r)) && runeSlots(w) === 2, 'it starts with the four runes and both slots');
  const events = play(w, `${talkTo('maren')}; ${talkTo('fen')}; name Nowhere; wait 5`);
  assert.deepEqual(beats(events), []);
  assert.ok(!events.some(e => e.type === 'town-named'));
  assert.equal(must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, told(w, must(villagerRow('maren'), "villagerRow('maren')").talk.hello));
  assert.equal(w.story.beat, '');
}

// --- the mage's name ----------------------------------------------------------------------------------------------

{
  // he has the script's name for him unless the player gave another, cleaned as the town's is
  assert.equal(DEFAULT_MAGE, line('names.mage'));
  assert.equal(mageName(newWorld(1)), DEFAULT_MAGE, 'a plain world\'s mage has the script\'s name');
  assert.equal(mageName(newGame(1)), DEFAULT_MAGE, 'so does a new game nobody named him in');
  assert.equal(mageName(newGame(1, '  nell  ')), 'Nell', 'a name given as the game begins is his');
  assert.equal(mageName(newGame(1, '7!')), DEFAULT_MAGE, 'nothing usable left: the script\'s name');
  // a line says {name} for his name and {town} for the town's
  const w = newGame(2, 'Nell');
  w.story.town = 'Elm Bay';
  assert.equal(told(w, '{name} of {town}, {name}!'), 'Nell of Elm Bay, Nell!');
  // Maren wrote the letter, so she greets him by name; and a game saved before he had one loads with the first name
  const events = play(w, 'wait 90; tp 24.2 24.1; face n; interact');
  assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'maren' && e.line.includes('Nell')), 'Maren says his name');
  const old = parseObj(saveText(w)), story = obj(obj(old, 'world'), 'story');
  delete story.mage;
  assert.equal(mageName(must(loadSave(JSON.stringify(old)), 'the old save')), DEFAULT_MAGE);
}

// --- a new game: the arrival --------------------------------------------------------------------------------------

{
  const w = newGame(3);
  assert.ok(w.story.guided && !w.story.named && inIntro(w));
  assert.deepEqual([w.time.day, w.time.minutes, w.mage.area, w.mage.dir], [1, ARRIVE_MINUTES, 'town', 'north']);
  assert.ok(RUNES.every(r => runeKnown(w, r)) && runeSlots(w) === 1, 'he arrives with all four runes and one slot');
  assert.ok(leading(w, 'maren') && !leading(w, 'wick'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [must(must(PATHS.welcome, 'PATHS.welcome').points[0], 'PATHS.welcome.points[0]').x, must(must(PATHS.welcome, 'PATHS.welcome').points[0], 'PATHS.welcome.points[0]').y], 'Maren waits on the south road');
  assert.equal(must(objective(w), 'objective(w)').goal, must(beatRow('arrive'), "beatRow('arrive')").goal);
  assert.equal(must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]').villager, 'maren');

  // he walks in by himself: the keys are not read until he has
  const y0 = w.mage.y;
  let events = play(w, 'walk s 60');
  assert.ok(w.mage.y < y0 - 60, 'walking south is ignored: he walks north into town');
  play(w, 'wait 30');
  const rested = w.mage.y;
  play(w, 'walk s 10');
  assert.ok(w.mage.y > rested, 'then the player has him');
  // every rune is his, in one slot: a second press starts the combination over
  events = play(w, 'rune 3; rune 4');
  assert.deepEqual(eventsOf(events, 'rune-pressed').map(e => e.combo), [['earth'], ['wind']]);
  assert.equal(runeSlots(w), 1);
  play(w, 'clear');

  // Maren welcomes him and the story waits for a name
  events = play(w, 'tp 24.2 24.1; face n; interact; wait 1');
  assert.deepEqual(talks(events), ['maren']);
  assert.deepEqual([must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").more], [told(w, must(LINES.welcome[0], 'LINES.welcome[0]')), LINES.welcome.slice(1).map(l => told(w, l))]);
  assert.deepEqual(beats(events), ['name']);
  assert.ok(must(w.villagers.byId.maren, 'w.villagers.byId.maren').met, 'that was the two of them meeting');
  assert.equal(must(objective(w), 'objective(w)').goal, 'Name the town');
  // talking to her again changes nothing, and she does not walk off yet
  play(w, 'wait 60');
  assert.equal(actor(w, 'maren').y, must(must(PATHS.welcome, 'PATHS.welcome').points[0], 'PATHS.welcome.points[0]').y);

  // naming it sends her off to the square
  events = play(w, 'name willowmere');
  assert.deepEqual(eventsOf(events, 'town-named').map(e => e.name), ['Willowmere']);
  assert.equal(townName(w), 'Willowmere');
  assert.equal(must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, withTown(must(LINES.named[0], 'LINES.named[0]'), 'Willowmere'));
  assert.deepEqual(beats(events), ['follow-maren']);
  events = play(w, 'name Other');
  assert.equal(townName(w), 'Willowmere', 'the town is named once');

  // she waits for a mage who does not follow, never further ahead than she will wait
  play(w, 'wait 600');
  const gap = (): number => Math.hypot(actor(w, 'maren').x - w.mage.x, actor(w, 'maren').y - w.mage.y);
  assert.ok(gap() <= LEAD.wait + LEAD.speed / 60 + 1 && actor(w, 'maren').state === 'idle', `she waits for him (${gap().toFixed(0)} px ahead)`);
  assert.equal(w.story.beat, 'follow-maren');
  // her own routine leaves her alone meanwhile, even in the evening
  const held = { x: actor(w, 'maren').x, y: actor(w, 'maren').y };
  w.time.minutes = 19 * 60;
  play(w, 'wait 120');
  assert.deepEqual({ x: actor(w, 'maren').x, y: actor(w, 'maren').y }, held);
  w.time.minutes = ARRIVE_MINUTES + 20;

  // following her to the square: she says her piece and goes back to her day
  events = play(w, 'walk n 200; walk w 70; walk n 110; wait 200');
  assert.deepEqual(beats(events), ['meet']);
  assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'maren' && e.line === withTown(must(LINES.square[0], 'LINES.square[0]'), 'Willowmere')));
  assert.ok(!leading(w, 'maren'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").x, must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").y]);
  let o = must(objective(w), 'objective(w)');
  assert.equal(o.goal, fill(must(beatRow('meet'), "beatRow('meet')").goal, { n: 1, of: 5 }));
  assert.deepEqual(o.spots.map(s => s.villager).sort(), ['fen', 'isolde', 'tobin', 'wick']);

  // meeting the rest, Wick last
  events = play(w, ['fen', 'isolde', 'tobin'].map(talkTo).join('; '));
  // the ones with a first job for him ask it in the same breath as hello
  const asked = eventsOf(events, 'talk').map(e => [e.villager, e.about, e.more?.length ?? 0]);
  assert.deepEqual(asked, [['fen', undefined, 0], ['isolde', 'ask', 1], ['tobin', 'ask', 1]]);
  assert.equal(must(objective(w), 'objective(w)').goal, fill(must(beatRow('meet'), "beatRow('meet')").goal, { n: 4, of: 5 }));
  events = play(w, talkTo('wick'));
  assert.deepEqual(beats(events), ['lantern']);
  assert.equal(w.requests.byId['wick-lantern']?.taken, true, 'he asks for the lantern at once; lighting it is the first spell');
  o = must(objective(w), 'objective(w)');
  assert.deepEqual([o.goal, o.hint, o.spots.length], [must(beatRow('lantern'), "beatRow('lantern')").goal, must(beatRow('lantern'), "beatRow('lantern')").hint, 1]);
  events = play(w, 'tp 19 16.4; face n; rune 1; cast; wait 90');
  assert.ok(events.some(e => e.type === 'request-done' && e.request === 'wick-lantern'));
  assert.equal(must(objective(w), 'objective(w)').goal, goals('lantern').told);
  assert.equal(w.story.beat, 'lantern');

  // his thanks ends the first lesson, and the story points at the next one in the table: the field, where water soaks all it reaches
  events = play(w, talkTo('wick'));
  assert.equal(must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").about, 'thanks');
  assert.deepEqual(beats(events), ['field']);
  assert.deepEqual([must(objective(w), 'objective(w)').goal, must(objective(w), 'objective(w)').spots.length], [must(beatRow('field'), "beatRow('field')").goal, 1]);
  // they can be done in any order: the boulder first, and then the field, which leads on past it to the washing
  events = play(w, `${BOULDER_SPOT}; rune 3; cast; wait 90`);
  assert.ok(events.some(e => e.type === 'boulder-cracked') && w.story.beat === 'field');
  events = play(w, `${BOULDER_SPOT}; rune 3; cast; wait 90`);
  assert.ok(events.some(e => e.type === 'request-done' && e.request === 'isolde-boulder') && w.story.beat === 'field');
  events = play(w, WATER_FIELD);
  assert.ok(events.some(e => e.type === 'request-done' && e.request === 'tobin-plots'), `the field is watered: ${JSON.stringify(w.requests.byId['tobin-plots'])}`);
  assert.deepEqual(beats(events), ['washing']);
  // Maren met him on the road, before any of this: she still has to ask
  assert.deepEqual([must(objective(w), 'objective(w)').goal, must(must(objective(w), 'objective(w)').spots[0], 'its spot').villager], [goals('washing').ask, 'maren']);
  assert.equal(must(eventsOf(play(w, talkTo('maren')), 'talk')[0], 'her words').about, 'ask');
  events = play(w, DRY_WASHING);
  assert.ok(events.some(e => e.type === 'request-done' && e.request === 'maren-washing'));
  assert.deepEqual(beats(events), ['ask-maren'], 'with every element used once, Maren is the one to see: Wick does not show the way until she says so');
  assert.ok(!leading(w, 'wick'));
  assert.deepEqual([must(objective(w), 'objective(w)').goal, must(objective(w), 'objective(w)').spots.map(s => s.villager)], [must(beatRow('ask-maren'), "beatRow('ask-maren')").goal, ['maren']]);
  events = play(w, `wait 300; ${talkTo('wick')}; area hill; area tower; wait 2; area town; wait 2`);
  assert.deepEqual([beats(events), w.story.beat, leading(w, 'wick')], [[], 'ask-maren', false], 'nothing but Maren moves the story on, not even going up alone');

  // Maren calls to Wick; once her words are read he answers, and sets off, first toward the mage and then down the lane
  events = play(w, `${SPOT.maren}; face n; interact`);
  const send = must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]");
  assert.deepEqual([send.villager, [send.line, ...(send.more ?? [])]], ['maren', [must(requestRow('maren-washing'), 'her job').thanks, ...LINES.sendOff].map(l => told(w, l))], 'thanks for the washing comes first');
  assert.equal(w.requests.byId['maren-washing']?.thanked, true);
  assert.deepEqual([beats(events), talks(events)], [['follow-wick'], ['maren']]);
  assert.ok(leading(w, 'wick'));
  assert.deepEqual(loadSave(saveText(w)), w, 'a save between the two of them reads back the same');
  events = play(w, 'wait 1');
  assert.deepEqual(eventsOf(events, 'talk').map(e => [e.villager, e.line]), [['wick', told(w, must(LINES.wickLeads[0], 'LINES.wickLeads[0]'))]]);
  const start = { x: actor(w, 'wick').x, y: actor(w, 'wick').y };
  events = play(w, 'wait 120');
  assert.deepEqual(talks(events), [], 'he says it once');
  assert.ok(Math.hypot(actor(w, 'wick').x - start.x, actor(w, 'wick').y - start.y) > TILE, 'he does not wait for a mage he is walking toward');
  // the mage keeps up along the lane
  events = followWick(w);
  assert.deepEqual(beats(events), ['tower'], `Wick reached the end of the lane with the mage: ${describe(w)}`);
  assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'wick' && e.line === LINES.lane[0]));
  // the way to the tower is the lane's end here, and the tower's door on the hill
  const way = must(wayTo(w, must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]')), 'wayTo(w, objective(w).spots[0])');
  assert.ok(way.exit && way.x < 20, 'the marker is on the way out to the hill');
  // Wick walks home by himself
  w.time.minutes = ARRIVE_MINUTES + 120;
  play(w, 'wait 1500');
  assert.ok(!leading(w, 'wick'));
  assert.deepEqual([actor(w, 'wick').x, actor(w, 'wick').y], [must(must(villagerRow('wick'), "villagerRow('wick')").route[0], "villagerRow('wick').route[0]").x, must(must(villagerRow('wick'), "villagerRow('wick')").route[0], "villagerRow('wick').route[0]").y]);

  // up to the tower and in: the card, and the bed is the last thing asked
  events = play(w, 'area hill');
  const door = must(wayTo(w, must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]')), 'wayTo(w, objective(w).spots[0])');
  assert.ok(door.exit && Math.abs(door.x - 16 * TILE) < 12, 'on the hill the marker is on the tower\'s door');
  events = play(w, 'area tower; wait 1');
  assert.deepEqual(beats(events), ['home']);
  assert.deepEqual(eventsOf(events, 'story-card').map(e => e.card), ['home']);
  assert.equal(must(objective(w), 'objective(w)').goal, must(beatRow('home'), "beatRow('home')").goal);
  assert.ok(wayTo(w, must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]')) && !must(wayTo(w, must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]')), 'wayTo(w, objective(w).spots[0])').exit);

  // a save in the middle of the story reads back the same
  assert.deepEqual(loadSave(saveText(w)), w);

  // sleeping ends the arrival; day 2 begins with the board
  events = play(w, 'tp 6.3 5.9; face e; sleep; wait 1');
  assert.ok(!inIntro(w));
  assert.deepEqual([w.time.day, w.story.beat], [2, 'board']);
  events = play(w, 'area town; tp 26.7 12.8; face n; interact; wait 1');
  // then Old Fen's targets, a shape for each (what they do is in tests/primer.ts)
  assert.deepEqual(beats(events), ['practice']);
  assert.deepEqual([must(objective(w), 'objective(w)').goal, must(must(objective(w), 'objective(w)').spots[0], 'its spot').villager], [goals('practice').ask, 'fen']);
  events = play(w, talkTo('fen'));
  assert.ok(eventsOf(events, 'talk').length === 1 && !beats(events).length && runeSlots(w) === 1);
  assert.equal(must(objective(w), 'objective(w)').goal, must(beatRow('practice'), "beatRow('practice')").goal);
  events = play(w, 'deed target-bolt; deed target-spray; wait 2');
  assert.deepEqual(beats(events), ['']);
  assert.equal(objective(w), null, 'nothing more is asked that day');
}

// --- the arrival can be walked away from ---------------------------------------------------------------------------

// asleep before the town is named: it keeps its name, the arrival is over, and everyone is where they belong
{
  const w = newGame(4);
  play(w, 'wait 90; area tower; tp 6.3 5.9; face e; sleep; wait 2');
  assert.deepEqual([w.time.day, w.mage.area, inIntro(w), w.story.named, townName(w)], [2, HOME_AREA, false, true, DEFAULT_TOWN]);
  assert.ok(!leading(w, 'maren'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").x, must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").y]);
  assert.equal(w.story.beat, 'board');
  // Maren is met like anyone else now
  const events = play(w, `area town; ${talkTo('maren')}`);
  assert.equal(must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, told(w, must(villagerRow('maren'), "villagerRow('maren')").talk.hello));
}

// a mage who stands in Wick's way holds him up only a moment, wherever he stands, and is not stuck in him after; and it works in the evening too
for (const [x, y, clock] of [[20.1, 15.5, 0], [20.5, 14.4, 0], [19.6, 14.4, 0], [21.3, 13, 19 * 60]] as const) {
  const w = newGame(7);
  play(w, 'wait 90');
  Object.assign(w.story, { beat: 'ask-maren', lead: null, named: true });
  if (clock) w.time.minutes = clock;
  play(w, 'area hill; wait 1; area town'); // everyone is put where the hour has them
  const maren = actor(w, 'maren');
  play(w, `tp ${maren.x / TILE} ${maren.y / TILE + 0.75}; face n; interact; wait 1`);
  assert.equal(w.story.beat, 'follow-wick', describe(w));
  play(w, `tp ${x} ${y}; wait 200`);
  const from = { x: w.mage.x, y: w.mage.y };
  assert.ok(must(w.story.lead, 'the lead').next >= 2 && Math.hypot(actor(w, 'wick').x - from.x, actor(w, 'wick').y - from.y) > 30, `he got past a mage at ${x}, ${y}: ${describe(w)}`);
  play(w, 'walk s 20');
  assert.ok(Math.hypot(w.mage.x - from.x, w.mage.y - from.y) > 10, 'and the mage can walk on');
  followWick(w);
  assert.equal(w.story.beat, 'tower', `and led him to the end of the lane from ${x}, ${y}: ${describe(w)}`);
}

// going on ahead of Wick: the tower is asked for at once, and he goes home
{
  const w = newGame(5);
  play(w, `wait 90; tp 24.2 24.1; face n; interact; wait 1; name Tidewell; wait 2; tp 21.3 13.2; wait 900`);
  assert.equal(w.story.beat, 'meet', `standing where she is headed, she stops beside him and the walk is over: ${describe(w)}`);
  play(w, `${['fen', 'isolde', 'tobin', 'wick', 'maren'].map(talkTo).join('; ')}; tp 19 16.4; face n; rune 1; cast; wait 90; ${talkTo('wick')}; ${BOULDER_SPOT}; rune 3; cast; wait 90; rune 3; cast; wait 90; ${WATER_FIELD}; ${DRY_WASHING}; ${talkTo('maren')}`);
  assert.equal(w.story.beat, 'follow-wick');
  const events = play(w, 'wait 30; area hill; wait 2');
  assert.deepEqual(beats(events), ['tower']);
  play(w, 'area town; wait 2');
  assert.ok(!leading(w, 'wick'));
  assert.deepEqual([actor(w, 'wick').x, actor(w, 'wick').y], [must(must(villagerRow('wick'), "villagerRow('wick')").route[0], "villagerRow('wick').route[0]").x, must(must(villagerRow('wick'), "villagerRow('wick')").route[0], "villagerRow('wick').route[0]").y]);
}

// --- the days after ---------------------------------------------------------------------------------------------

{
  const w = newGame(6);
  // day 3: Old Fen's warning first (the defenses come with the day), then the forest, gathering, and making a defense
  let events = play(w, 'calm; wait 90; day 2; wait 1');
  assert.deepEqual([w.time.day, w.story.beat], [3, 'fen-warning']);
  assert.ok(events.some(e => e.type === 'defenses-unlocked'));
  events = play(w, `area town; ${talkTo('fen')}`);
  assert.deepEqual([must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").line, must(eventsOf(events, 'talk')[0], "eventsOf(events, 'talk')[0]").more], [withTown(must(LINES.fenWarning[0], 'LINES.fenWarning[0]'), DEFAULT_TOWN), LINES.fenWarning.slice(1).map(l => withTown(l, DEFAULT_TOWN))], 'he gives his warning, with the town named wherever the script names it');
  assert.deepEqual([beats(events), must(objective(w), 'objective(w)').goal], [['forest'], must(beatRow('forest'), "beatRow('forest')").goal]);
  assert.ok(must(wayTo(w, must(must(objective(w), 'objective(w)').spots[0], 'objective(w).spots[0]')), 'wayTo(w, objective(w).spots[0])').x > 47 * TILE, 'the marker is on the east road out of town');
  events = play(w, 'area forest; wait 1');
  assert.deepEqual(beats(events), ['gather']);
  events = play(w, 'tp 7 10.6; face n; interact; wait 1');
  assert.deepEqual(beats(events), ['craft'], describe(w));
  events = play(w, 'give thorn 4; give firewood 2; make trap; wait 1');
  assert.deepEqual(beats(events), ['']);
  // day 4, the first night: set a defense, then be there
  events = play(w, 'day 1; wait 1');
  assert.deepEqual(beats(events), ['place']);
  assert.deepEqual(eventsOf(events, 'night-omen').map(e => [e.omen, e.night]), [['morning', 1]]);
  events = play(w, 'area town; tp 30 14.2; face e; hold trap; cast; wait 1');
  assert.ok(events.some(e => e.type === 'defense-placed'), describe(w));
  assert.deepEqual([beats(events), must(objective(w), 'objective(w)').goal], [['ready'], must(beatRow('ready'), "beatRow('ready')").goal]);
  assert.deepEqual(eventsOf(events, 'night-omen').map(e => e.omen), ['scout'], 'the scout is seen the first time he is in town');
  // day 5: the bench (and brewing after it); a beat left undone is dropped with its day
  events = play(w, 'day 1; wait 1');
  assert.deepEqual([w.time.day, beats(events)], [5, ['bench']]);
  events = play(w, 'gold 40; give herb 5; give shroom 2; give honey 1; area tower; tp 1.94 5; face n; repair; wait 1');
  assert.ok(events.some(e => e.type === 'repaired'), describe(w));
  assert.deepEqual(beats(events), ['brew']);
  events = play(w, 'brew healing; wait 1');
  assert.deepEqual(beats(events), ['']);
  // day 6: setting one down again; day 7: the night again
  events = play(w, 'day 1; wait 1');
  assert.deepEqual(beats(events), ['place']);
  events = play(w, 'give trap 1; area town; tp 30 16.2; face e; place trap; wait 1');
  assert.ok(events.some(e => e.type === 'defense-placed'), describe(w));
  assert.deepEqual(beats(events), ['']);
  events = play(w, 'day 1; wait 1');
  assert.deepEqual([beats(events), must(objective(w), 'objective(w)').goal], [['ready'], must(beatRow('ready'), "beatRow('ready')").goal]);
  assert.deepEqual(eventsOf(events, 'night-omen').map(e => [e.omen, e.night]), [['morning', 2]]);
  events = play(w, 'clock 20:59; wait 70');
  assert.ok(events.some(e => e.type === 'night-started'));
  assert.equal(objective(w), null);
  // the tally counts what the week's page shows
  assert.ok(w.story.tally.gold >= 0 && w.story.tally.monsters === 0);
  assert.deepEqual(loadSave(saveText(w)), w);
}

// the tally: monsters beaten and gold earned, guided or not
{
  const w = newWorld(8);
  play(w, 'tp 44 7; face e; gold 0; give herb 2; area town; tp 28.8 12.4; face n; sell herb; sell herb; wait 1');
  assert.equal(w.story.tally.gold, w.progress.gold);
  assert.ok(w.progress.gold > 0);
}

// --- saves ------------------------------------------------------------------------------------------------------

// a save from before the story is a plain world: named, unguided, and it keeps the earth rune it had
{
  const old = parseObj(saveText(newWorld(2))), world = obj(old, 'world');
  delete world.story;
  obj(world, 'progress').unlocks = [];
  world.version = old.version = 7;
  const w = must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))');
  assert.ok(w, 'a version 7 save still loads');
  assert.equal(w.version, WORLD_VERSION);
  assert.ok(!w.story.guided && w.story.named && runeSlots(w) === 2, 'and keeps the two slots it always had');
  assert.deepEqual(w.story, newWorld(2).story);
}

console.log('story ok');
