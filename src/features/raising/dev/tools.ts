// Raising the tower's dev tools: script commands that put it at any stage, the snapshots a preview opens in, its lines for
// the script editor, and what the bot does about it each morning of its week.
import type { Bot } from '../../../dev/bot';
import { num } from '../../../dev/commands';
import { entryOf, type EntryRow, type ScriptEntry } from '../../../dev/scriptEntry';
import { newGame } from '../../../game/world';
import type { FeatureTools } from '../../kinds';
import { PlansOverlay } from '../look/plans';
import { beginFloors } from '../rules/raise';
import { canStock } from '../rules/needs';
import { asks, awake, isLit, nextFloor } from '../rules/reading';
import { stoneAt } from '../rules/stands';
import { FLOOR_ROWS, STONES } from '../rules/tables';

/** Everything the next floor takes, for a snapshot that opens with it in the bag. */
const WORKSHOP_GOODS = 'give stone 60; give ore 15; give boss-heart 1', TOP_GOODS = 'give deepstone 12; give boss-heart 2';
const BY_THE_DOOR = 'area hill; tp 12.25 12.6; face n; clock 10:00; mana 999; give potion-blue 6';

export const raisingTools: FeatureTools = {
  commands: {
    ruin: { takes: '', does: 'the tower falls into ruin, as a new game finds it (an edit)', run: (_, out) => { out.edit(beginFloors); } },
    floors: { takes: '<0-3> [layers]', does: 'so many floors of the tower stand, with so many layers of the next one done (an edit)', run: ({ a, b, line }, out) => {
      const up = num(a, line), layers = b === undefined ? 0 : num(b, line);
      const next = FLOOR_ROWS[up];
      if (up < 0 || up > FLOOR_ROWS.length || layers < 0 || layers >= (next?.layers ?? 1)) throw new Error(`"${line}": the tower has no such stage`);
      out.edit(w => { const jobs = w.floors.jobs; beginFloors(w); Object.assign(w.floors, { up, layers, stocked: layers > 0, jobs }); });
    } },
    helped: { takes: '<n>', does: 'n requests finished in all, as raising the tower counts them (an edit)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.floors.jobs = n; }); } },
    stock: { takes: '', does: 'give what the next floor of the tower takes, as the button on its plans does', run: (_, out) => { out.press({ act: { kind: 'stock' } }); } },
  },
  recipes: [
    // the first morning at the ruin; then with all that the workshop takes in the bag, and all that the top floor takes; and
    // inside the workshop, at its bench with something to brew
    { id: 'tower-ruin', label: 'Tower: the ruin', from: 'arrived', script: `floors 0; ${BY_THE_DOOR}; tp 14.4 13.6; face w` },
    { id: 'tower-workshop', label: 'Tower: raise the workshop', from: 'day-5', script: `floors 1; unwild fallen; unwild door-weeds; helped 6; ${WORKSHOP_GOODS}; ${BY_THE_DOOR}` },
    { id: 'workshop', label: 'Tower: inside the workshop', from: 'day-6', script: 'floors 2; unwild; gold 200; give herb 6; give shroom 6; give honey 2; give salt 2; area tower-workshop; tp 4.6 4.6; face n; repair bench; upgrade still; wait 2; clock 10:00' },
    { id: 'tower-top', label: 'Tower: raise the top floor', from: 'day-6', script: `floors 2; unwild; helped 14; ${TOP_GOODS}; gold 400; give ore 8; give crystal 6; ${BY_THE_DOOR}` },
  ],
  script: raisingScript,
  preview(id) {
    if (!id.startsWith('raise.')) return null;
    const floor = id === 'raise.button' ? 1 : FLOOR_ROWS.findIndex(f => id === `raise.${f.key}.title`);
    if (floor < 1) return 'toast';
    return () => {
      const world = newGame(1);
      Object.assign(world.floors, { up: floor, jobs: 99 });
      for (const i of FLOOR_ROWS[floor]?.items ?? []) world.bag.items[i.item] = i.count;
      return new PlansOverlay(world, () => undefined);
    };
  },
  errands: raiseErrand,
};

function raisingScript(): ScriptEntry[] {
  const out: ScriptEntry[] = [], add = (e: Omit<EntryRow, 'section' | 'group'>): void => { out.push(entryOf({ section: 'Tower', group: 'Raising the tower', ...e })); };
  const top = 'Pops up at the top of the screen';
  add({ id: 'raise.woke', label: 'The rune stones wake', note: `${top} when the four stones round the tower wait for the mage's spells. All four have to burn at once.`, max: 60 });
  for (const f of FLOOR_ROWS) add({ id: `raise.${f.key}`, label: `A floor stands: ${f.key}`, note: `${top} when this floor's last layer is up: what it brings.`, max: 60 });
  for (const f of FLOOR_ROWS.filter(r => r.items.length)) add({ id: `raise.${f.key}.title`, label: `The plans: ${f.key}`, note: 'The heading over what the next floor takes.', max: 22 });
  add({ id: 'raise.button', label: 'Their button', note: 'Gives everything the floor takes. It wakes the rune stones.', max: 14 });
  add({ id: 'raise.first', label: 'An order for a floor that does not stand', note: "In the smith's order book, in place of the button, for an upgrade whose floor of the tower is not raised yet.", max: 44 });
  add({ id: 'raise.rest', label: 'The same, in an older game', note: 'The same place, in a game from before the tower was a ruin: its top floor comes with the other five upgrades.', max: 44 });
  return out;
}

/** Light the four stones, one after the other round the tower, for as long as they are awake. */
function raiseErrand(bot: Bot, attempt: (what: string, run: () => boolean) => boolean): void {
  const w = bot.world;
  if (!w.floors.ruined) return;
  if (canStock(w) && bot.use('hill', 'plans')) bot.act({ kind: 'stock' });
  while (awake(w)) {
    const next = nextFloor(w), layers = w.floors.layers;
    if (!attempt(`raise the ${next?.key ?? 'tower'}`, () => {
      if (!bot.travel('hill')) return false;
      bot.rest(40, 7200);
      const done = (): boolean => nextFloor(w) !== next || w.floors.layers !== layers;
      for (let round = 0; round < 3 && !done(); round++) for (let i = 0; i < STONES.length && !done(); i++) {
        if (isLit(w, i)) continue;
        bot.castAt('hill', stoneAt(i), [asks(w, i)], 34);
        bot.wait(40, () => isLit(w, i) || done());
      }
      return done();
    })) return;
    bot.note(`raised a layer of the ${next?.key ?? 'tower'}`);
  }
}
