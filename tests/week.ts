// The whole first week, played from New game by the bot (src/dev/bot.ts) the way a player who prepares would: the
// guided arrival, each day's requests, the forest, the bench, the defenses and the night. It checks that the week
// can be played through at all, and that preparing wins the night. No wording here: the bot reads the game.
import assert from 'node:assert/strict';
import { Bot } from '../src/dev/bot';
import { playWeek } from '../src/dev/week';
import { REQUESTS } from '../src/game/data/requests';
import { WAVES } from '../src/game/data/waves';
import { DEFENSE } from '../src/game/defense';
import { newGame } from '../src/game/world';

const bot = new Bot(newGame(1));
const report = playWeek(bot);
const w = bot.world;

assert.equal(report.days.length, 7, 'seven days, each one ended');
assert.deepEqual(report.days.map(d => d.day), [1, 2, 3, 4, 5, 6, 7]);
assert.ok(report.days.slice(0, 6).every(d => d.reason === 'slept'), `he got to bed every night (${report.days.map(d => d.reason).join(', ')})`);
assert.equal(w.time.day, 8, 'and woke on the eighth morning');
assert.ok(!w.story.beat, `the story ran out of things to ask (${w.story.beat})`);
assert.ok(report.tally.stuck <= 3, `the bot found its way (${report.tally.stuck} times stuck)`);
assert.equal(report.tally.downs, 0, 'never knocked out');

// the requests: a player who does what is asked finishes nearly all of them
assert.ok(report.done.length >= REQUESTS.length - 1, `requests done: ${report.done.join(', ')}; missed: ${report.missed.join(', ')}`);
assert.ok(report.spells >= 5, `${report.spells} spells found on the way`);
assert.ok(report.days[5].gold >= 60, `gold in hand on the last morning of preparing (${report.days[5].gold})`);

// the night: it came, he had defenses down, every monster was dealt with and the inn stood with most of its door
const night = report.night;
assert.ok(night, 'the defense night came');
assert.equal(night.result, 'won', `inn ${night.innHp} of ${night.innMax}, killed ${night.killed}`);
assert.ok(night.placed >= 3, `${night.placed} defenses set`);
assert.equal(night.killed, WAVES.reduce((n, r) => n + r.count, 0), 'nothing got away');
assert.equal(night.innMax, DEFENSE.innHp);
assert.ok(night.innHp >= DEFENSE.innHp * 0.5, `the inn kept most of its door (${night.innHp} of ${night.innMax})`);
assert.equal(report.days[6].reason, 'defended');
console.log('week ok');
