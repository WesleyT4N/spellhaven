// What the bot does about the growing town each morning of its week (dev/week.ts): clears a wild patch on its way out of the
// tower, then builds.
import type { Bot } from '../../../dev/bot';
import { builtArea } from '../../../game/here';
import { boonOn } from '../rules/boons';
import { patchOf, stonesWait } from '../rules/grown';
import { BATHE_USE, HOMES, NEWCOMERS, WILDS, type Element } from '../rules/tables';
import { layBlock, travellersAsk, wants } from '../rules/town';

type Attempt = (what: string, run: () => boolean) => boolean;

export function growingErrands(bot: Bot, attempt: Attempt): void {
  if (!bot.world.town.growing) return;
  clearHill(bot, attempt);
  townWork(bot, attempt);
}

/** Cast an element at a building or a wild thing from right beside it, until `done`. False if a few casts have not done it. */
function castOn(bot: Bot, area: string, prop: string, element: Element, done: () => boolean): boolean {
  for (let n = 0; n < 3 && !done(); n++) {
    const p = bot.travel(area) ? builtArea(bot.world, area).props.find(q => q.id === prop) : undefined;
    if (!p) return done();
    bot.rest(16);
    bot.castAt(area, p, [element], 34);
    bot.wait(40, done);
  }
  return done();
}
/** The growing town: spend a load of stone on the first home that can have it, let Sela build first, raise whatever has its stones laid, and wake what is finished. */
function townWork(bot: Bot, attempt: Attempt): void {
  if (travellersAsk(bot.world) && bot.use('town', 'sela') && bot.act({ kind: 'welcome', who: 'sela' })) bot.note('let Sela build first');
  if (!bot.travel('town')) return;
  // (a load at a time: one more may have come with the requests done since)
  for (let home = HOMES.find(h => layBlock(bot.world, h.id) === null); home && stonesWait(bot.world.town); home = HOMES.find(h => layBlock(bot.world, h.id) === null)) {
    const id = home.id;
    if (!attempt(`lay the ${id}`, () => bot.use('town', 'stone-load') !== null && bot.act({ kind: 'lay', home: id }))) break;
    bot.note(`gave the ${id} its stones`);
  }
  for (const id of [...HOMES.map(h => h.id), ...NEWCOMERS.map(n => n.building)]) {
    for (let want = wants(bot.world, id); want; want = wants(bot.world, id)) {
      const { element, done } = want;
      if (!attempt(`raise the ${id}`, () => castOn(bot, 'town', id, element, () => { const now = wants(bot.world, id); return now?.element !== element || now.done !== done; }))) return;
    }
  }
  if (bot.world.town.newcomers['sela']?.look === 'stone' && !boonOn(bot.world, 'bath')) {
    attempt('fill the pool', () => castOn(bot, 'town', 'pool', 'water', () => bot.world.town.pool !== 'dry'));
    attempt('heat the pool', () => castOn(bot, 'town', 'pool', 'fire', () => bot.world.town.pool === 'hot'));
    if (builtArea(bot.world, 'town').props.some(p => p.use === BATHE_USE)) bot.use('town', 'pool');
  }
}
/** Clear the next wild patch of the hill on the way out. */
function clearHill(bot: Bot, attempt: Attempt): void {
  const next = WILDS.find(r => !bot.world.town.cleared.includes(r.id));
  const piece = next && builtArea(bot.world, 'hill').props.find(p => patchOf(p.id) === next.id);
  if (next && piece) attempt(`clear ${next.id}`, () => castOn(bot, 'hill', piece.id, next.clears, () => bot.world.town.cleared.includes(next.id)));
}
