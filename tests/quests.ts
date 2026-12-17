// The quest tracker and the quest log (src/scenes/questView.ts, overlays/requests.ts), without a screen: which one
// quest the tracker follows, when it shows one as done, and what the log lists.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { newGame, newWorld, type World } from '../src/game/world';
import { currentQuest, QuestTracker } from '../src/scenes/questView';
import { logEntries } from '../src/scenes/overlays/requests';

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

console.log('quests: ok');
