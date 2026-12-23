// "Villagers and requests": their day, what they ask for and how the game knows it is done. Tab "Villagers and requests" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { clockText } from '../../../src/game/calendar';
import { villagerRow, VILLAGERS } from '../../../src/game/data/villagers';
import { requestRow } from '../../../src/game/data/requests';
import { HEART_POINTS, MAX_HEARTS } from '../../../src/game/villagers';
import { must } from '../../../src/must';
import { knows, near, note, press, scene, sheet, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

const HEARTH = must(requestRow('maren-hearth'), 'the job of the hearth');
const PLOT = 'day 1; area town; teach; job tobin-plots; clock 10:00; mana 999';
/** Everyone's name over their head, one after another. */
function names(s: Shot, from: number): void {
  s.world.areas['town']?.actors.filter(a => a.kind === 'villager').forEach((a, i) => {
    const p = s.spot(a.x, a.y, 52);
    if (p.x > 40 && p.x < W - 40 && p.y > 30) note(s, p, villagerRow(a.row)?.name ?? '', Math.max(0, Math.min(1, (s.t - from - i * 0.18) / 0.25)), { size: 24 });
  });
}
const hearth = `day 1; area town; teach; job maren-hearth; clock 9:00; mana 999; tp 18.2 13.6; face n; wait 2`;

export const villagersRequests: Section = {
  id: 'villagers-requests', title: 'Villagers and requests', tab: 'Villagers and requests',
  pages: ['villagers.md', 'requests.md', 'quests.md'],
  scenes: [
    scene({
      say: 'Five villagers live in this town. Each one walks a route set by the clock: out to work in the morning, and home at six.',
      cuts: [
        { setup: 'day 1; area town; clock 9:00; tp 27.6 15.4; face n; wait 200', look: () => ({ x: 27.2 * TILE, y: 13.4 * TILE, zoom: 1 }) },
        { on: 'out', setup: 'day 1; area town; clock 6:00; tp 27.6 16.4; face n; wait 2', speed: 2.4, look: () => ({ x: 24.6 * TILE, y: 13 * TILE, zoom: 1.1 }) },
        { on: 'home', setup: 'day 1; area town; clock 17:59; tp 27.6 16.4; face n; wait 40', speed: 2.4, look: () => ({ x: 24.6 * TILE, y: 13 * TILE, zoom: 1.1 }) },
      ],
      tail: 2,
      over: (s, i) => { if (i === 0) { names(s, 0.5); sheet(s, -40, 330, 'villagers', VILLAGERS.map(v => ({ text: v.name, right: v.role })), while_(s, ['live'])); } else note(s, { x: W / 2, y: H - 60 }, clockText(s.world.time.minutes, 10), 1, { size: 40 }); },
    }),
    scene({
      say: 'They all need help sometimes. A request is a row in a table: who asks, what for, and what they give you.',
      cuts: [{ setup: 'day 1; area town; teach; job maren-hearth; clock 9:00; tp 20 14; face n; wait 2', keys: n => (n > 30 && n < 60 ? { y: -1 } : {}), look: () => ({ x: 21.6 * TILE, y: 12.6 * TILE, zoom: 1.25 }) }],
      over: s => {
        const lit = (a: string, b?: string): boolean => s.t > s.at(a) - 0.05 && (b === undefined || s.t < s.at(b) - 0.05);
        sheet(s, -50, 90, HEARTH.title, [
          { text: 'from', right: villagerRow(HEARTH.from)?.name ?? '', lit: lit('who', 'what') },
          { text: 'goal', right: 'fire on the hearth', lit: lit('for', 'and') },
          { text: 'reward', right: `${HEARTH.reward.gold ?? 0} gold, stew, ${HEARTH.hearts} heart`, lit: lit('give') },
        ], while_(s, ['row']));
      },
    }),
    scene({
      say: 'New jobs come in every morning, and some hang on the board in the square. Take one, and the line under the clock keeps count for you.',
      cuts: [
        { setup: 'day 4; area town; teach; job daily-imps; job daily-herbs; job isolde-forge; clock 9:00; tp 26.5 14.6; face n; wait 2', keys: n => (n > 20 && n < 62 ? { y: -1 } : {}), hud: 1 },
        { on: 'board', ready: s => { s.world.mage.x = 26.5 * TILE; s.world.mage.y = 12.8 * TILE; s.world.mage.dir = 'north'; s.hook.step(1, { interact: true }); }, hud: 1 },
        { on: 'take', setup: 'day 4; area forest; teach; job daily-imps; take daily-imps; track daily-imps; clock 10:00; calm; mana 999; tp 25.5 11.8; face e; wait 2', ready: s => { knows(s); near(s, ['bramble-imp', 2.6, 0], ['bramble-imp', 4, -0.6]); }, hud: 1,
          keys: press({ ...spell(30, ['fire', 'fire']), ...spell(130, ['fire', 'fire']) }), look: s => ({ x: s.world.mage.x + 400, y: s.world.mage.y - 300, zoom: 1.35 }) },
      ],
    }),
    scene({
      say: "A job doesn't care how you do it. It only waits for something to be true: a hearth is lit, a plot is wet, two imps are gone.",
      cuts: [
        { setup: hearth, ready: s => { s.hook.run('take maren-hearth'); }, look: () => ({ x: 19.6 * TILE, y: 12.6 * TILE, zoom: 1.2 }) },
        { on: 'hearth', keys: press(spell(1, ['fire'])), look: () => ({ x: 18.6 * TILE, y: 12.4 * TILE, zoom: 1.4 }) },
        { on: 'plot', setup: `${PLOT}; tp 9.6 21.4; face w; wait 2`, keys: press(spell(1, ['water', 'water'])), look: s => ({ x: s.world.mage.x - 40, y: s.world.mage.y, zoom: 1.35 }) },
        { on: 'two', setup: 'day 4; area forest; teach; clock 10:00; calm; mana 999; tp 25.5 11.8; face e; wait 2', ready: s => { near(s, ['bramble-imp', 1.7, 0], ['bramble-imp', 2.3, 0.7]); }, keys: press({ ...spell(1, ['fire', 'fire'], 'spray'), ...spell(62, ['fire', 'fire'], 'spray') }), look: s => ({ x: s.world.mage.x + 40, y: s.world.mage.y, zoom: 1.35 }) },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'Help someone and they like you more. There are five hearts to fill, with a hundred points in each. For now, that is all the hearts do.',
      cuts: [{
        setup: 'day 1; area town; teach; clock 10:00; tp 21.3 13.6; face n; wait 2', hud: 1,
        ready: s => { must(s.world.villagers.byId['maren'], 'Maren').friendship = 2.4 * HEART_POINTS; s.hook.step(1, { interact: true }); },
        look: s => ({ x: s.world.mage.x, y: s.world.mage.y + 400, zoom: 1.22 }),
      }],
      over: s => { const m = must(s.world.villagers.byId['maren'], 'Maren'); sheet(s, -50, 60, 'Maren', [{ text: 'friendship', right: `${Math.round(m.friendship)} of ${MAX_HEARTS * HEART_POINTS}`, lit: true }], while_(s, ['hundred'])); },
    }),
  ],
};
