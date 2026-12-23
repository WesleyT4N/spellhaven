// "Gameplay": the tables, and how a new part of the game joins. Tab "Gameplay" of the shareable doc.
import contentList from '../../../src/features/content.ts?raw';
import rulesList from '../../../src/features/rules.ts?raw';
import { ITEMS } from '../../../src/game/data/items';
import { monsterRow, MONSTERS } from '../../../src/game/data/monsters';
import { DAILIES } from '../../../src/game/data/requests';
import { SPELLS } from '../../../src/game/data/spells';
import { FEATURE_MONSTERS } from '../../../src/features/content';
import { must } from '../../../src/must';
import { near, press, scene, sheet, spell, while_ } from '../cuts';
import type { Section } from '../section';
import type { Shot } from '../shot';

const folders = (text: string): string[] => [...new Set([...text.matchAll(/from '\.\/(\w+)\//g)].map(m => m[1] ?? ''))];
/** The features in the order they step, as RULES lists them. */
const TURNS = must(/RULES[^=]*= \[([^\]]*)\]/.exec(rulesList)?.[1], 'the list RULES in rules.ts').split(',').map(r => r.trim().replace('Rules', ''));
const IMP = monsterRow('bramble-imp');
const ROW = 'unwild; area hill; teach; clock 11:00; calm; tp 25 13.4; face n; mana 999; monster bramble-imp 22.0 10; monster capling 23.4 10; monster lantern-shade 24.8 10; monster shell-crab 26.2 10; monster dusk-moth 27.6 10; monster bark-ram 22.4 11.6; monster balm-toad 24.0 11.6; monster rubble-mite 25.6 11.6; monster drip-slime 27.2 11.6; wait 2';
const MINE = 'day 6; floor 3; teach; mana 99; wait 40';
const spellwork = press({ 40: { lock: true }, ...spell(60, ['fire']), ...spell(130, ['earth', 'wind']), ...spell(230, ['water']), ...spell(320, ['fire', 'wind']) });
const guests = (s: Shot): void => { near(s, ['rubble-mite', 3.4, 0.6], ['drip-slime', -3, 1.4], ['rubble-mite', -4.4, -0.6], ['drip-slime', 4, 2.4]); };

export const gameplay: Section = {
  id: 'gameplay', title: 'Gameplay', tab: 'Gameplay',
  pages: ['content-tables.md', 'features.md', 'plugging-in.md'],
  scenes: [
    scene({
      say: 'Most of what you meet in the game is a row in a table. One row for each monster, each spell, each item, each job.',
      cuts: [{ setup: ROW, look: (_, t) => ({ x: 24.8 * 32, y: 11.6 * 32, h: 20, zoom: 1.15 + t * 0.03 }) }],
      over: s => { sheet(s, 50, 60, 'tables', [{ text: 'monsters', right: String(MONSTERS.length), lit: s.t > s.at('monster') && s.t < s.at('spell') }, { text: 'spells', right: String(SPELLS.length), lit: s.t > s.at('spell') && s.t < s.at('item') }, { text: 'items', right: String(ITEMS.length), lit: s.t > s.at('item') && s.t < s.at('job') }, { text: 'daily jobs', right: String(DAILIES.length), lit: s.t > s.at('job') }], while_(s, ['row']), 270); },
    }),
    scene({
      say: 'This row is the bramble imp: its health, its speed, how hard it hits, and how long it warns you first. Change a number, and the imp changes.',
      cuts: [
        { setup: 'area forest; teach; clock 11:00; tp 25.5 11.8; face e; mana 99; calm; wait 2', ready: s => { near(s, ['bramble-imp', 4, 0]); }, look: () => ({ x: 27.6 * 32, y: 11.8 * 32, h: 14, zoom: 1.35 }) },
        { on: 'speed', ready: s => { s.hook.run('calm off'); }, look: () => ({ x: 27.6 * 32, y: 11.8 * 32, h: 14, zoom: 1.35 }) },
        { on: 'change', setup: 'area forest; teach; clock 11:00; tp 25.5 11.8; face e; mana 99; wait 2', ready: s => { near(s, ['bramble-imp', 4.4, 0]); }, speed: 1.9, look: () => ({ x: 27.6 * 32, y: 11.8 * 32, h: 14, zoom: 1.35 }) },
      ],
      over: s => {
        const lit = (a: string, b: string): boolean => s.t > s.at(a) - 0.05 && s.t < s.at(b) - 0.05;
        sheet(s, 50, 60, IMP.name, [{ text: 'hp', right: String(IMP.hp), lit: lit('health', 'speed') }, { text: 'speed', right: String(IMP.speed), lit: lit('speed', 'hard') || s.t > s.at('change') }, { text: 'damage', right: String(IMP.damage), lit: lit('hard', 'long') }, { text: 'windup', right: String(IMP.windup), lit: lit('long', 'change') }], while_(s, ['bramble']), 300);
      },
    }),
    scene({
      say: 'A new part of the game gets a folder of its own. The mine was the first. Its rules, its rows, its looks and its test tools all sit together.',
      cuts: [{ setup: MINE, ready: guests, keys: spellwork }],
      over: s => { const lit = (a: string, b: string): boolean => s.t > s.at(a) - 0.05 && s.t < s.at(b) - 0.05; sheet(s, -50, 60, 'src/features/mine/', [{ text: 'rules/', lit: lit('rules', 'rows') }, { text: 'content.ts', lit: lit('rows', 'looks') }, { text: 'look.ts', lit: lit('looks', 'test') }, { text: 'dev.ts', lit: lit('test', 'all') }], while_(s, ['folder'])); },
    }),
    scene({
      say: 'It joins in through shared lists. Its monsters go on the list of monsters, its floors on the list of areas, and its turn on the list of things to step.',
      cuts: [{ setup: 'day 6; floor 4; teach; mana 99; wait 40', ready: guests, keys: spellwork }],
      over: s => {
        sheet(s, -40, 36, 'monsters', FEATURE_MONSTERS.slice(0, 2).map(m => ({ text: m.name, lit: true })), while_(s, ['monsters']), 280);
        sheet(s, -40, 202, 'areas', [{ text: 'mountain', lit: true }, { text: 'mine', lit: true }], while_(s, ['areas']), 280);
        sheet(s, -40, 368, 'each step', TURNS.map(f => ({ text: f, lit: f === 'mine' })), while_(s, ['turn']), 280);
      },
    }),
    scene({
      say: "The old mage's trail came in the same way. So did the growing town, and the queen under the mine.",
      cuts: [
        { setup: 'day 5; teach; floor 5; area hill; clock 7:00; tp 16.2 15.2; face w; mana 99; wait 2', keys: press({ 40: { rune: 0 }, 50: { cast: true } }) },
        { on: 'growing', setup: 'day 5; grow; build inn stone; build farmhouse stone; build smithy stone; townlevel 6; unwild; build bathhouse stone; area town; clock 10:00; tp 35 19.4; face e; wait 2', keys: () => ({ x: 1 }) },
        { on: 'queen', setup: 'day 7; teach; area hall', ready: s => { s.world.duel.met = true; s.hook.run('walk n 100; wait 150'); }, look: s => ({ x: s.world.mage.x, y: s.world.mage.y, h: 60, zoom: 1.1 }) },
      ],
      over: (s, i) => { sheet(s, -50, 60, 'src/features/', folders(contentList).map(f => ({ text: `${f}/`, lit: f === ['trail', 'growing', 'queen'][i] })), 1); },
    }),
    scene({
      say: 'So the game can keep growing, while the code in the middle stays small.',
      tail: 1.8,
      cuts: [{ setup: 'day 7; area town; teach; clock 17:20; tp 21.6 21.6; face n; wait 2', keys: n => (n < 110 ? { y: -1 } : {}) }],
    }),
  ],
};
