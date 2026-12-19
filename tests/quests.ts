// The quest tracker and the quest log (src/scenes/questView.ts, overlays/requests.ts), without a screen: which one
// quest the tracker follows, when it shows one as done, and what the log lists.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { newGame, newWorld, type World } from '../src/game/world';
import { currentQuest, QuestTracker } from '../src/scenes/questView';
import { logEntries, QuestLogOverlay, questWays } from '../src/scenes/overlays/requests';
import { ALL_REQUESTS, requestRow } from '../src/game/data/requests';
import { must } from '../src/must';
import { NO_UI, type UiInput } from '../src/scenes/controls';

const key = (w: World): string | undefined => currentQuest(w)?.key;
/** The quest a tracker shows as just done (read through a call, so a check on it does not narrow it for later lines). */
const doneKey = (t: QuestTracker): string | undefined => t.done?.quest.key;

{
  // a new game: the story's goal is the quest, and the log lists it first with how to do it
  const w = newGame(1);
  assert.equal(key(w), 'story:arrive');
  assert.equal(currentQuest(w)?.title, 'Talk to Maren');
  const first = logEntries(w, false)[0];
  assert.ok(first?.kind === 'story' && first.goal === 'Talk to Maren' && first.hint !== undefined && !first.hint.includes('['), 'the how-to names the key');
  const touch = logEntries(w, true)[0];
  assert.ok(touch?.kind === 'story' && touch.hint !== first.hint, 'a touch screen gets its own how-to');
}
{
  // a plain world has no story: the first request taken is the quest, until another is chosen
  const w = newWorld(1);
  play(w, 'day 1; wait 1');
  assert.equal(key(w), undefined, 'nothing taken, nothing to do');
  play(w, 'take maren-hearth; take tobin-plots');
  assert.equal(key(w), 'request:tobin-plots', 'the first in the table');
  assert.equal(currentQuest(w)?.count, '0/6');
  play(w, 'track maren-hearth');
  assert.equal(key(w), 'request:maren-hearth');
  assert.equal(currentQuest(w, null)?.key, 'request:tobin-plots', 'the log can ask what the tracker will show before the World hears');
  assert.deepEqual(logEntries(w).map(e => e.kind), ['request', 'request'], 'no story, no story line in the log');
}
{
  // a request on show that pays out stays a moment as done; one that runs out just goes
  const w = newWorld(5), t = new QuestTracker();
  t.update(w, play(w, 'calm; xp 30; day 1; wait 1; take maren-hearth; track maren-hearth'));
  assert.equal(doneKey(t), undefined);
  t.update(w, play(w, 'tp 18.6 12.7; face n; rune 1; cast; wait 80'));
  assert.equal(w.requests.byId['maren-hearth']?.status, 'done');
  assert.equal(doneKey(t), 'request:maren-hearth');
  const u = new QuestTracker(), v = newWorld(1);
  u.update(v, play(v, 'day 1; wait 1; take maren-hearth'));
  u.update(v, play(v, 'day 2; wait 1'));
  assert.equal(doneKey(u), undefined, 'a request that ran out is not shown as done');
}
{
  // the story's goal moving on within the day is a quest done, and heard; a goal left at nightfall is not
  const w = newGame(1), t = new QuestTracker();
  t.update(w, []);
  w.story.beat = 'name';
  assert.equal(t.update(w, []), 'story');
  assert.equal(doneKey(t), 'story:arrive');
  const v = newGame(1), u = new QuestTracker();
  u.update(v, []);
  v.time.day = 2; v.story.beat = 'board';
  assert.equal(u.update(v, []), null);
  // it fades and goes
  for (let i = 0; i < 200; i++) t.update(w, []);
  assert.equal(t.done, null);
}

{
  // a log longer than its list scrolls: the keys keep the choice in sight, a finger slid up the list scrolls it
  // without picking anything, and a tap that does not slide still picks a quest
  const w = newWorld(1);
  const jobs = ['herbs', 'firewood', 'redcaps', 'ore', 'fish', 'imps', 'caplings', 'shade', 'plots', 'hearth', 'forge', 'lantern', 'washing', 'trough', 'hay'];
  play(w, `day 1; wait 1; ${jobs.map(j => `job daily-${j}; take daily-${j}`).join('; ')}; wait 1`);
  const n = logEntries(w).length;
  assert.ok(n >= 15, `a long log (${n})`);
  const log = new QuestLogOverlay(w), ui = (o: Partial<UiInput>): UiInput => ({ ...NO_UI, ...o });
  for (let i = 0; i < n + 3; i++) log.update(ui({ down: true }));
  assert.equal(log.selected, n - 1, 'the keys reach the last quest');
  assert.ok(log.top > 0, 'and the list scrolled to show it');
  const bottom = log.top;
  for (let i = 0; i < n; i++) log.update(ui({ up: true }));
  assert.equal(log.top, 0, 'back at the top');
  log.update(ui({ wheel: 1 }));
  assert.equal(log.top, 1, 'the wheel scrolls');
  log.update(ui({ wheel: -1 }));
  assert.equal(log.top, 0);
  // find a point on the list's third row by tapping down the screen until the choice lands on it
  let row: { x: number; y: number } | undefined;
  for (let y = 0; y < 384 && !row; y++) for (let x = 0; x < 640 && !row; x += 8) {
    const probe = new QuestLogOverlay(w);
    probe.update(ui({ tap: { x, y }, drop: { x, y } }));
    if (probe.selected === 2) row = { x, y };
  }
  if (!row) throw new Error('no point on the third row');
  const slide = new QuestLogOverlay(w);
  slide.update(ui({ tap: row, point: row }));
  slide.update(ui({ point: { x: row.x, y: row.y - 40 } }));
  slide.update(ui({ drop: { x: row.x, y: row.y - 40 } }));
  assert.equal(slide.selected, 0, 'a slide picks nothing');
  assert.equal(slide.top, 2, 'it scrolled two rows with the finger');
  assert.ok(bottom >= slide.top);
}

// the quest log shows the ways to do a request as icons read from its goal: "/" between ways, "+" inside one
{
  const icons = (id: string): string[][] => questWays(must(requestRow(id), id).goal).map(way => way.map(p => (p.kind === 'icon' ? p.name : p.sprite) + (p.n > 1 ? ` x${p.n}` : '')));
  assert.deepEqual(icons('maren-hearth'), [['rune_ember_20'], ['icon_firewood x3']], 'fire, or three firewood');
  assert.deepEqual(icons('isolde-forge'), [['rune_ember_20', 'rune_gale_20'], ['rune_ember_20 x3']], 'fire and wind together, or fire three times');
  assert.deepEqual(icons('tobin-plots'), [['rune_tide_20 x6']], 'the six plots are one part asked six times');
  assert.deepEqual(icons('fen-wound'), [['rune_tide_20', 'rune_root_20'], ['icon_potion_red']], 'healing is water and earth');
  assert.deepEqual(icons('daily-imps'), [['monsters/bramble-imp.png x2']], 'a hunt shows the monster');
  // every request has a way to show, so no quest's detail is left without one
  for (const row of ALL_REQUESTS) assert.ok(questWays(row.goal).length > 0, `${row.id} has a way to show`);
}

console.log('quests: ok');
