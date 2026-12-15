// Play the first week from New game to the morning after the defense night with the bot (src/dev/bot.ts), and
// print what happened: what each day earned, which requests were done, how the night went. It is how the week's
// numbers are checked without a person at the keys.
//
//   npm run week                    one week, seed 1
//   npm run week -- --seed 3        another seed
//   npm run week -- --log           every note the bot made on the way
//   npm run week -- --lazy          a player who sets no defenses and brews nothing
//   npm run week -- --extras        a fuller day: he also combs the beach and keeps a herb garden by the tower
//   npm run week -- --hands 4       a player who pauses now and then in a fight; each number is a different one
import { Bot, clock } from '../src/dev/bot';
import { playWeek } from '../src/dev/week';
import { newGame } from '../src/game/world';

const args = process.argv.slice(2);
const flag = (name: string): boolean => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const log = flag('--log'), lazy = flag('--lazy'), extras = flag('--extras');
const num = (name: string, or: number): number => { const i = args.indexOf(name); if (i < 0) return or; const n = Number(args[i + 1]); args.splice(i, 2); return n; };
const seed = num('--seed', 1), hands = num('--hands', 0);

const bot = new Bot(newGame(seed), hands);
const report = playWeek(bot, { lazy, extras });
if (log) for (const l of bot.log) console.log(l);
for (const d of report.days) {
  console.log(`day ${d.day}: ended ${clock(d.ended)} (${d.reason}), gold ${d.gold} (${d.goldGained >= 0 ? '+' : ''}${d.goldGained}), xp ${d.xp}, lowest hp ${d.lowHp}, lowest mana ${d.lowMana}, hurt ${d.hurt}, casts ${d.casts}, kills ${d.kills}`);
  if (d.requests.length) console.log(`    requests: ${d.requests.join(', ')}`);
  if (d.notes.length) console.log(`    ${d.notes.join('; ')}`);
}
console.log(`requests done ${report.done.length} of ${report.done.length + report.missed.length}${report.missed.length ? ` (missed: ${report.missed.join(', ')})` : ''}`);
console.log(`spells found ${report.spells}, hearts ${report.hearts}, downs ${report.tally.downs}, stuck ${report.tally.stuck}, eaten ${JSON.stringify(report.tally.eaten)}`);
for (const n of report.nights) console.log(`night of day ${n.day}: ${n.result}, inn ${n.innHp} of ${n.innMax}, killed ${n.killed}, defenses set so far ${n.placed}, mage hurt ${n.hurt}, downs ${n.downs}`);
if (!report.nights.length) console.log('night: never came');
