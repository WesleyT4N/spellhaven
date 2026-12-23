// Raising the tower's dev tools: script commands that put it at any stage, the snapshots a preview opens in, its lines for
// the script editor, and what the bot does about it each morning of its week.
import type { Bot } from '../../../dev/bot';
import { num } from '../../../dev/commands';
import { entryOf, type EntryRow, type ScriptEntry } from '../../../dev/scriptEntry';
import { itemRow } from '../../../game/data/items';
import { UPGRADES } from '../../../game/data/upgrades';
import { newGame } from '../../../game/world';
import type { FeatureTools } from '../../kinds';
import { PlansOverlay } from '../look/plans';
import { beginFloors } from '../rules/raise';
import { canStock } from '../rules/needs';
import { asks, awake, isLit, nextFloor } from '../rules/reading';
import { stoneAt } from '../rules/stands';
import { FLOOR_ROWS, SEAL_MENDED, STONES } from '../rules/tables';

/** Everything the next floor takes, for a snapshot that opens with it in the bag. */
const WORKSHOP_GOODS = 'give stone 60; give ore 15; give boss-heart 1', TOP_GOODS = 'give deepstone 12; give boss-heart 2';
const BY_THE_DOOR = 'area hill; tp 12.25 12.6; face n; clock 10:00; mana 999; give potion-blue 6';

/** Every floor raised and every upgrade built. */
const FINISHED = `floors 3; unwild; teach; ${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}`;

export const raisingTools: FeatureTools = {
  commands: {
    ruin: { takes: '', does: 'the tower falls into ruin, as a new game finds it (an edit)', run: (_, out) => { out.edit(beginFloors); } },
    floors: { takes: '<0-3> [layers]', does: 'so many floors of the tower stand, with so many layers of the next one done (an edit)', run: ({ a, b, line }, out) => {
      const up = num(a, line), layers = b === undefined ? 0 : num(b, line);
      const next = FLOOR_ROWS[up];
      if (up < 0 || up > FLOOR_ROWS.length || layers < 0 || layers >= (next?.layers ?? 1)) throw new Error(`"${line}": the tower has no such stage`);
      out.edit(w => { const jobs = w.floors.jobs; beginFloors(w); Object.assign(w.floors, { up, layers, stocked: layers > 0, jobs }); });
    } },
    light: { takes: '<0-4> | wait', does: 'the tower is finished and the seal mended, and the light burns on its spire with so many stones charged for the shield; or, with `wait`, all is ready for the mage to light it (an edit; build its upgrades with `upgrade` first)', run: ({ a, line }, out) => {
      const n = a === 'wait' ? 0 : num(a, line);
      if (n < 0 || n > STONES.length) throw new Error(`"${line}": there are ${STONES.length} stones`);
      out.edit(w => {
        const jobs = w.floors.jobs;
        beginFloors(w);
        Object.assign(w.floors, { up: FLOOR_ROWS.length, jobs, light: a !== 'wait', charge: STONES.map((_, i) => i < n) });
        if (!w.story.done.includes(SEAL_MENDED)) w.story.done.push(SEAL_MENDED);
      });
    } },
    helped: { takes: '<n>', does: 'n requests finished in all, as raising the tower counts them (an edit)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.floors.jobs = n; }); } },
    stock: { takes: '', does: 'give what the next floor of the tower takes, as the button on its plans does', run: (_, out) => { out.press({ act: { kind: 'stock' } }); } },
  },
  recipes: [
    // the first morning at the ruin; then with only a part of what the workshop takes, with all that the workshop takes in the bag, and all that the top floor takes; and
    // inside the workshop, at its bench with something to brew
    { id: 'tower-ruin', topic: 'tower', label: 'The ruin', from: 'arrived', script: `floors 0; ${BY_THE_DOOR}; tp 14.4 13.6; face w` },
    { id: 'tower-plans', topic: 'tower', label: 'What the workshop takes', from: 'day-5', script: `floors 1; unwild fallen; unwild door-weeds; helped 2; give stone 60; give ore 4; ${BY_THE_DOOR}` },
    { id: 'tower-workshop', topic: 'tower', label: 'Raise the workshop', from: 'day-5', script: `floors 1; unwild fallen; unwild door-weeds; helped 6; ${WORKSHOP_GOODS}; ${BY_THE_DOOR}` },
    { id: 'workshop', topic: 'brewing', label: 'Brew in the workshop', from: 'day-6', script: 'floors 2; unwild; gold 200; give herb 6; give shroom 6; give honey 2; give salt 2; area tower-workshop; tp 4.6 4.6; face n; repair bench; upgrade still; wait 2; clock 10:00' },
    { id: 'tower-top', topic: 'tower', label: 'Raise the top floor', from: 'day-6', script: `floors 2; unwild; helped 14; ${TOP_GOODS}; gold 400; give ore 8; give crystal 6; ${BY_THE_DOOR}` },
    // the finished tower at dusk, its stones waiting to light the spire; lit, on the day of a raid, with nothing charged yet;
    // and the raid itself, with the shield full
    { id: 'spire', topic: 'tower', label: 'Light the spire', from: 'day-6', script: `${FINISHED}; weather clear; light wait; ${BY_THE_DOOR}; clock 18:30` },
    { id: 'shield-charge', topic: 'tower', label: 'Charge the shield', from: 'day-7-evening', script: `${FINISHED}; light 0; ${BY_THE_DOOR}; clock 17:00` },
    { id: 'raid-shield', topic: 'raids', label: 'The shield over the inn', from: 'day-7-evening', script: `${FINISHED}; light 4; area town; tp 22.5 16.5; face s; mana 999; clock 20:50` },
  ],
  script: raisingScript,
  preview(id) {
    if (!id.startsWith('raise.')) return null;
    const how = id.startsWith('raise.how.') ? id.slice('raise.how.'.length) : null, jobs = id === 'raise.jobs' || how === 'jobs';
    const floor = id === 'raise.button' || how === 'ready' || jobs ? 1
      : FLOOR_ROWS.findIndex(f => id === `raise.${f.key}.title` || f.items.some(i => i.item === how));
    if (floor < 1) return 'toast';
    return () => {
      const world = newGame(1), all = how === null || how === 'ready';
      Object.assign(world.floors, { up: floor, jobs: all && !jobs ? 99 : 0 });
      if (all || jobs) for (const i of FLOOR_ROWS[floor]?.items ?? []) world.bag.items[i.item] = i.count;
      const plans = new PlansOverlay(world, () => undefined);
      if (how && !all && !jobs) plans.pick(how);
      return plans;
    };
  },
  errands: raiseErrand,
};

function raisingScript(): ScriptEntry[] {
  const out: ScriptEntry[] = [], add = (e: Omit<EntryRow, 'section' | 'group'>): void => { out.push(entryOf({ section: 'Tower', group: 'Raising the tower', ...e })); };
  const top = 'Pops up at the top of the screen';
  add({ id: 'raise.woke', label: 'The rune stones wake', note: `${top} when the four stones round the tower wait for the mage's spells. All four have to burn at once.`, max: 60 });
  for (const f of FLOOR_ROWS) add({ id: `raise.${f.key}`, label: `A floor stands: ${f.key}`, note: `${top} when this floor's last layer is up: what it brings.`, max: 60 });
  add({ id: 'raise.light', label: 'The spire can be lit', note: `${top} once the tower is finished, every upgrade is built and the seal in the mine is mended: the four stones wait again.`, max: 66 });
  add({ id: 'raise.lit', label: 'The spire is lit', note: `${top} as the light catches on the spire. The four stones now charge a shield over the inn for each raid.`, max: 66 });
  add({ id: 'raise.low', label: 'The shield is not charged', note: `${top} on the morning of a raid when not all four stones are lit.`, max: 66 });
  add({ id: 'raise.broken', label: 'The shield breaks', note: `${top} in a raid when the monsters break through the shield over the inn.`, max: 60 });
  for (const f of FLOOR_ROWS.filter(r => r.items.length)) add({ id: `raise.${f.key}.title`, label: `The plans: ${f.key}`, note: 'The heading over what the next floor takes.', max: 22 });
  add({ id: 'raise.jobs', label: 'The plans: requests', note: 'What the count of finished requests is called, in the list beside the names of the materials.', max: 16 });
  const how = 'Under the list, for the thing picked in it: how to get it.';
  for (const id of new Set(FLOOR_ROWS.flatMap(f => f.items.map(i => i.item)))) add({ id: `raise.how.${id}`, label: `How to get it: ${itemRow(id)?.name ?? id}`, note: how, max: 60 });
  add({ id: 'raise.how.jobs', label: 'How to get it: requests', note: how, max: 60 });
  add({ id: 'raise.how.ready', label: 'The mage has it all', note: 'In the same place once nothing is missing: what comes after the button.', max: 80 });
  add({ id: 'raise.button', label: 'Their button', note: 'Gives everything the floor takes. It wakes the rune stones.', max: 14 });
  add({ id: 'raise.first', label: 'An order for a floor that does not stand', note: "In the smith's order book, in place of the button, for an upgrade whose floor of the tower is not raised yet.", max: 44 });
  add({ id: 'raise.rest', label: 'The same, in an older game', note: 'The same place, in a game from before the tower was a ruin: its top floor comes with the other five upgrades.', max: 44 });
  return out;
}

/** Light the four stones, one after the other round the tower, for as long as they are awake. */
function raiseErrand(bot: Bot, attempt: (what: string, run: () => boolean) => boolean): void {
  const w = bot.world;
  if (w.floors.light) { chargeErrand(bot, attempt); return; }
  if (!w.floors.ruined) return;
  if (canStock(w) && bot.use('hill', 'plans')) bot.act({ kind: 'stock' });
  while (awake(w) && !w.floors.light) {
    const next = nextFloor(w), layers = w.floors.layers;
    if (!attempt(`raise the ${next?.key ?? 'tower'}`, () => {
      if (!bot.travel('hill')) return false;
      bot.rest(40, 7200);
      const done = (): boolean => w.floors.light || nextFloor(w) !== next || w.floors.layers !== layers;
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

/** Charge every stone the last raid put out. */
function chargeErrand(bot: Bot, attempt: (what: string, run: () => boolean) => boolean): void {
  const w = bot.world;
  if (w.floors.charge.every(Boolean)) return;
  attempt('charge the shield', () => {
    if (!bot.travel('hill')) return false;
    for (let round = 0; round < 3; round++) for (let i = 0; i < STONES.length; i++) {
      if (isLit(w, i)) continue;
      bot.rest(10, 3600);
      bot.castAt('hill', stoneAt(i), [asks(w, i)], 34);
      bot.wait(40, () => isLit(w, i));
    }
    return w.floors.charge.every(Boolean);
  });
}
