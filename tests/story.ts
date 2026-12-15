// The story: the guided arrival on day 1, the beats of the days after, the town's name, and what a save keeps of it.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { describe } from '../src/dev/ascii';
import { WALKER_FEET } from '../src/game/actors';
import { canStand, TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { RUNES } from '../src/game/data/runes';
import { ARRIVE_MINUTES, beatRow, CARDS, DAYS, DEFAULT_TOWN, INTRO, LANTERN_GOALS, LINES, NAME_MAX, PATHS, THIRD_RUNE, TOWN_NAMES } from '../src/game/data/story';
import { villagerRow } from '../src/game/data/villagers';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { unlocked } from '../src/game/progress';
import { runeKnown } from '../src/game/runes';
import { loadSave, saveText } from '../src/game/save';
import { fill, withTown } from '../src/game/script';
import { cleanName, inIntro, LEAD, leading, objective, townName, wayTo } from '../src/game/story';
import { HOME_AREA } from '../src/game/time';
import { newGame, newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';

const actor = (w: World, id: string) => w.areas.town.actors.find(a => a.id === id)!;
const beats = (events: GameEvent[]): string[] => eventsOf(events, 'story-beat').map(e => e.beat);
const talks = (events: GameEvent[]): string[] => eventsOf(events, 'talk').map(e => e.villager);
const rune = (id: string) => RUNES.find(r => r.id === id)!;
/** Stand just below a villager's day spot, facing them. */
const SPOT: Record<string, string> = { wick: 'tp 20.1 17.1', tobin: 'tp 7.5 23.1', maren: 'tp 21.3 13', fen: 'tp 25.4 13.8', isolde: 'tp 34.66 10.66' };
const talkTo = (id: string): string => `${SPOT[id]}; face n; interact; wait 1`;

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
      if (aim.prop) assert.ok(AREAS[aim.area].props.some(p => p.id === aim.prop), `${b.id} points at a prop that exists`);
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
  const row = villagerRow(path.villager)!, feet = { halfW: 9, halfD: 4 };
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1], b = path.points[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      assert.ok(canStand(AREAS[row.area], x, y, feet), `${id}: leg ${i} is blocked at tile ${(x / TILE).toFixed(1)}, ${(y / TILE).toFixed(1)}`);
      // and the mage, who is wider, can walk beside it
      assert.ok(canStand(AREAS[row.area], x, y, WALKER_FEET), `${id}: leg ${i} is too narrow for the mage at tile ${(x / TILE).toFixed(1)}, ${(y / TILE).toFixed(1)}`);
    }
  }
}
assert.deepEqual(PATHS.welcome.points.at(-1), villagerRow('maren')!.route[0], 'Maren ends her walk on her day spot');
assert.deepEqual(PATHS.lane.points[0], villagerRow('wick')!.route[0], 'Wick starts and ends his on his');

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
  assert.ok(runeKnown(w, rune('earth')) && !runeKnown(w, rune('wind')), 'it starts with the three runes');
  const events = play(w, `${talkTo('maren')}; ${talkTo('fen')}; name Nowhere; wait 5`);
  assert.deepEqual(beats(events), []);
  assert.ok(!events.some(e => e.type === 'town-named'));
  assert.equal(eventsOf(events, 'talk')[0].line, villagerRow('maren')!.talk.hello);
  assert.equal(w.story.beat, '');
}

// --- a new game: the arrival --------------------------------------------------------------------------------------

{
  const w = newGame(3);
  assert.ok(w.story.guided && !w.story.named && inIntro(w));
  assert.deepEqual([w.time.day, w.time.minutes, w.mage.area, w.mage.dir], [1, ARRIVE_MINUTES, 'town', 'north']);
  assert.ok(runeKnown(w, rune('fire')) && runeKnown(w, rune('water')), 'he arrives with two runes');
  assert.ok(!runeKnown(w, rune('earth')) && !runeKnown(w, rune('wind')));
  assert.ok(leading(w, 'maren') && !leading(w, 'wick'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [PATHS.welcome.points[0].x, PATHS.welcome.points[0].y], 'Maren waits on the south road');
  assert.equal(objective(w)!.goal, beatRow('arrive')!.goal);
  assert.equal(objective(w)!.spots[0].villager, 'maren');

  // he walks in by himself: the keys are not read until he has
  const y0 = w.mage.y;
  let events = play(w, 'walk s 60');
  assert.ok(w.mage.y < y0 - 60, 'walking south is ignored: he walks north into town');
  play(w, 'wait 30');
  const rested = w.mage.y;
  play(w, 'walk s 10');
  assert.ok(w.mage.y > rested, 'then the player has him');
  // a locked rune stays dark
  events = play(w, 'rune 3');
  assert.ok(events.some(e => e.type === 'rune-locked' && e.rune === 'earth'));

  // Maren welcomes him and the story waits for a name
  events = play(w, 'tp 24.2 24.1; face n; interact; wait 1');
  assert.deepEqual(talks(events), ['maren']);
  assert.deepEqual([eventsOf(events, 'talk')[0].line, eventsOf(events, 'talk')[0].more], [LINES.welcome[0], [LINES.welcome[1]]]);
  assert.deepEqual(beats(events), ['name']);
  assert.ok(w.villagers.byId.maren.met, 'that was the two of them meeting');
  assert.equal(objective(w)!.goal, 'Name the town');
  // talking to her again changes nothing, and she does not walk off yet
  play(w, 'wait 60');
  assert.equal(actor(w, 'maren').y, PATHS.welcome.points[0].y);

  // naming it sends her off to the square
  events = play(w, 'name willowmere');
  assert.deepEqual(eventsOf(events, 'town-named').map(e => e.name), ['Willowmere']);
  assert.equal(townName(w), 'Willowmere');
  assert.equal(eventsOf(events, 'talk')[0].line, withTown(LINES.named[0], 'Willowmere'));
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
  assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'maren' && e.line === withTown(LINES.square[0], 'Willowmere')));
  assert.ok(!leading(w, 'maren'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [villagerRow('maren')!.route[0].x, villagerRow('maren')!.route[0].y]);
  let o = objective(w)!;
  assert.equal(o.goal, fill(beatRow('meet')!.goal, { n: 1, of: 5 }));
  assert.deepEqual(o.spots.map(s => s.villager).sort(), ['fen', 'isolde', 'tobin', 'wick']);

  // meeting the rest, Wick last
  events = play(w, ['fen', 'isolde', 'tobin'].map(talkTo).join('; '));
  assert.equal(objective(w)!.goal, fill(beatRow('meet')!.goal, { n: 4, of: 5 }));
  events = play(w, talkTo('wick'));
  assert.deepEqual(beats(events), ['lantern']);
  assert.deepEqual([objective(w)!.goal, objective(w)!.spots[0].villager], [LANTERN_GOALS.ask, 'wick']);
  // he asks for the lantern; lighting it is the first spell
  play(w, talkTo('wick'));
  o = objective(w)!;
  assert.deepEqual([o.goal, o.hint, o.spots.length], [beatRow('lantern')!.goal, beatRow('lantern')!.hint, 1]);
  events = play(w, 'tp 19 16.4; face n; rune 1; cast; wait 90');
  assert.ok(events.some(e => e.type === 'request-done' && e.request === 'wick-lantern'));
  assert.equal(objective(w)!.goal, LANTERN_GOALS.told);
  assert.equal(w.story.beat, 'lantern');

  // his thanks runs on into showing the way, and he sets off down the lane
  events = play(w, talkTo('wick'));
  const thanks = eventsOf(events, 'talk')[0];
  assert.deepEqual([thanks.about, thanks.more], ['thanks', LINES.wickLeads]);
  assert.deepEqual(beats(events), ['follow-wick']);
  assert.ok(leading(w, 'wick'));
  // the mage keeps up along the lane
  events = [];
  for (const p of PATHS.lane.points.slice(1)) {
    for (let n = 0; n < 900 && Math.hypot(actor(w, 'wick').x - p.x, actor(w, 'wick').y - p.y) > 1; n++) {
      const wick = actor(w, 'wick'), dx = wick.x - w.mage.x, dy = wick.y + 30 - w.mage.y;
      events.push(...stepWorld(w, { ...IDLE, x: Math.abs(dx) > 6 ? Math.sign(dx) : 0, y: Math.abs(dy) > 6 ? Math.sign(dy) : 0 }));
    }
  }
  events.push(...play(w, 'wait 30'));
  assert.deepEqual(beats(events), ['tower'], `Wick reached the end of the lane with the mage: ${describe(w)}`);
  assert.ok(eventsOf(events, 'talk').some(e => e.villager === 'wick' && e.line === LINES.lane[0]));
  // the way to the tower is the lane's end here, and the tower's door on the hill
  const way = wayTo(w, objective(w)!.spots[0])!;
  assert.ok(way.exit && way.x < 20, 'the marker is on the way out to the hill');
  // Wick walks home by himself
  play(w, 'wait 1500');
  assert.ok(!leading(w, 'wick'));
  assert.deepEqual([actor(w, 'wick').x, actor(w, 'wick').y], [villagerRow('wick')!.route[0].x, villagerRow('wick')!.route[0].y]);

  // up to the tower and in: the card, and the bed is the last thing asked
  events = play(w, 'area hill');
  const door = wayTo(w, objective(w)!.spots[0])!;
  assert.ok(door.exit && Math.abs(door.x - 16 * TILE) < 12, 'on the hill the marker is on the tower\'s door');
  events = play(w, 'area tower; wait 1');
  assert.deepEqual(beats(events), ['home']);
  assert.deepEqual(eventsOf(events, 'story-card').map(e => e.card), ['home']);
  assert.equal(objective(w)!.goal, beatRow('home')!.goal);
  assert.ok(wayTo(w, objective(w)!.spots[0]) && !wayTo(w, objective(w)!.spots[0])!.exit);

  // a save in the middle of the story reads back the same
  assert.deepEqual(loadSave(saveText(w)), w);

  // sleeping ends the arrival; day 2 begins with the board and Old Fen's rune
  events = play(w, 'tp 5.6 5.4; face e; sleep; wait 1');
  assert.ok(!inIntro(w));
  assert.deepEqual([w.time.day, w.story.beat], [2, 'board']);
  events = play(w, 'area town; tp 26.7 12.8; face n; interact; wait 1');
  assert.deepEqual(beats(events), ['fen-rune']);
  events = play(w, talkTo('fen'));
  assert.deepEqual([eventsOf(events, 'talk')[0].line, eventsOf(events, 'talk')[0].more], [LINES.fenRune[0], LINES.fenRune.slice(1)]);
  assert.deepEqual(eventsOf(events, 'rune-unlocked').map(e => e.rune), ['earth']);
  assert.ok(unlocked(w, THIRD_RUNE) && runeKnown(w, rune('earth')));
  assert.equal(w.story.beat, '', 'nothing more is asked on day 2');
  assert.equal(objective(w), null);
  events = play(w, talkTo('fen'));
  assert.ok(!eventsOf(events, 'rune-unlocked').length && eventsOf(events, 'talk')[0].line !== LINES.fenRune[0], 'he hands it over once');
}

// --- the arrival can be walked away from ---------------------------------------------------------------------------

// asleep before the town is named: it keeps its name, the arrival is over, and everyone is where they belong
{
  const w = newGame(4);
  play(w, 'wait 90; area tower; tp 5.6 5.4; face e; sleep; wait 2');
  assert.deepEqual([w.time.day, w.mage.area, inIntro(w), w.story.named, townName(w)], [2, HOME_AREA, false, true, DEFAULT_TOWN]);
  assert.ok(!leading(w, 'maren'));
  assert.deepEqual([actor(w, 'maren').x, actor(w, 'maren').y], [villagerRow('maren')!.route[0].x, villagerRow('maren')!.route[0].y]);
  assert.equal(w.story.beat, 'board');
  // Maren is met like anyone else now, and Old Fen still has the rune whenever the mage comes by
  let events = play(w, `area town; ${talkTo('maren')}`);
  assert.equal(eventsOf(events, 'talk')[0].line, villagerRow('maren')!.talk.hello);
  events = play(w, `day 1; wait 1; ${talkTo('fen')}`);
  assert.deepEqual(eventsOf(events, 'rune-unlocked').map(e => e.rune), ['earth']);
}

// going on ahead of Wick: the tower is asked for at once, and he goes home
{
  const w = newGame(5);
  play(w, `wait 90; tp 24.2 24.1; face n; interact; wait 1; name Tidewell; wait 2; tp 21.3 13.2; wait 900`);
  assert.equal(w.story.beat, 'meet', `standing where she is headed, she stops beside him and the walk is over: ${describe(w)}`);
  play(w, `${['fen', 'isolde', 'tobin', 'wick', 'wick'].map(talkTo).join('; ')}; tp 19 16.4; face n; rune 1; cast; wait 90; ${talkTo('wick')}`);
  assert.equal(w.story.beat, 'follow-wick');
  const events = play(w, 'wait 30; area hill; wait 2');
  assert.deepEqual(beats(events), ['tower']);
  play(w, 'area town; wait 2');
  assert.ok(!leading(w, 'wick'));
  assert.deepEqual([actor(w, 'wick').x, actor(w, 'wick').y], [villagerRow('wick')!.route[0].x, villagerRow('wick')!.route[0].y]);
}

// --- the days after ---------------------------------------------------------------------------------------------

{
  const w = newGame(6);
  // day 3: Old Fen's warning first (the defenses come with the day, the fourth rune does not yet), then the forest, gathering, and making a defense
  let events = play(w, 'calm; wait 90; day 2; wait 1');
  assert.deepEqual([w.time.day, w.story.beat], [3, 'fen-warning']);
  assert.ok(events.some(e => e.type === 'defenses-unlocked') && !runeKnown(w, rune('wind')));
  events = play(w, `area town; ${talkTo('fen')}`);
  // the earth rune comes first if he never went to Old Fen for it; the warning is the next thing he says
  assert.equal(eventsOf(events, 'rune-unlocked').length, 1);
  events = play(w, talkTo('fen'));
  assert.deepEqual([eventsOf(events, 'talk')[0].line, eventsOf(events, 'talk')[0].more], [withTown(LINES.fenWarning[0], DEFAULT_TOWN), LINES.fenWarning.slice(1).map(l => withTown(l, DEFAULT_TOWN))], 'he gives his warning, with the town named wherever the script names it');
  assert.deepEqual([beats(events), objective(w)!.goal], [['forest'], beatRow('forest')!.goal]);
  assert.ok(wayTo(w, objective(w)!.spots[0])!.x > 47 * TILE, 'the marker is on the east road out of town');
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
  assert.deepEqual([beats(events), objective(w)!.goal], [['ready'], beatRow('ready')!.goal]);
  assert.deepEqual(eventsOf(events, 'night-omen').map(e => e.omen), ['scout'], 'the scout is seen the first time he is in town');
  // day 5: the bench (and brewing after it), and the fourth rune; a beat left undone is dropped with its day
  events = play(w, 'day 1; wait 1');
  assert.deepEqual([w.time.day, beats(events)], [5, ['bench']]);
  assert.ok(runeKnown(w, rune('wind')) && runeKnown(w, rune('earth')));
  events = play(w, 'gold 40; give herb 5; give shroom 2; give honey 1; area tower; tp 3.1 3.4; face n; repair; wait 1');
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
  assert.deepEqual([beats(events), objective(w)!.goal], [['ready'], beatRow('ready')!.goal]);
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
  const old = JSON.parse(saveText(newWorld(2)));
  delete old.world.story;
  old.world.progress.unlocks = [];
  old.world.version = old.version = 7;
  const w = loadSave(JSON.stringify(old))!;
  assert.ok(w, 'a version 7 save still loads');
  assert.equal(w.version, WORLD_VERSION);
  assert.ok(!w.story.guided && w.story.named && runeKnown(w, rune('earth')));
  assert.deepEqual(w.story, newWorld(2).story);
}

console.log('story ok');
