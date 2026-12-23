// "Store and alchemy": what is gathered, traded, brewed, grown and built. Tab "Store and alchemy" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { clockText } from '../../../src/game/calendar';
import { UPGRADES } from '../../../src/game/data/upgrades';
import { near, note, press, scene, sheet, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W } from '../shot';

const BENCH = 'day 4; floors 1; gold 100; give herb 8; give shroom 6; give honey 3; give salt 3; area tower; clock 9:00; tp 1.9 5.6; face n; repair bench; wait 30';
const PLOTS = 'day 4; unwild; area hill; teach; clock 9:00; mana 999';

export const storeAlchemy: Section = {
  id: 'store-alchemy', title: 'Store and alchemy', tab: 'Store and alchemy',
  pages: ['store.md', 'garden.md', 'drops.md', 'tower-upgrades.md'],
  scenes: [
    scene({
      say: "What you gather doesn't jump into your bag. It falls to the ground, lies there a moment, and flies to you when you come close.",
      cuts: [{
        setup: 'day 2; area forest; teach; clock 10:00; calm; mana 999; tp 25.5 11.8; face e; wait 2', ready: s => { near(s, ['bramble-imp', 2.8, 0], ['capling', 3.4, 0.5]); }, hud: 0,
        keys: press({ ...spell(30, ['fire', 'fire']), ...spell(110, ['fire', 'fire']) }, n => (n > 315 && n < 372 ? { x: 1 } : {})), look: () => ({ x: 27.2 * TILE, y: 11.8 * TILE, h: 12, zoom: 1.6 }),
      }],
    }),
    scene({
      say: 'The stall is open from six until six. Its menu only asks. The rules check your gold, and say yes or no.',
      cuts: [
        { setup: 'day 4; gold 200; give herb 8; give shroom 8; give shell 5; area town; tp 28.8 14; face n; clock 9:00; wait 2', keys: n => (n > 10 && n < 40 ? { y: -1 } : {}), hud: 1 },
        { on: 'menu', ready: s => { s.world.mage.x = 28.8 * TILE; s.world.mage.y = 12.4 * TILE; s.world.mage.dir = 'north'; s.hook.step(1, { interact: true }); }, each: (s, t) => { if (t > 1 && s.frame % 34 === 0) s.hook.ui({ confirm: true }); }, hud: 1 },
      ],
      tail: 1.6,
    }),
    scene({
      say: "In the tower, the bench turns herbs and mushrooms into potions. A brew runs on the game's clock, so it bubbles on while you are out.",
      cuts: [
        { setup: BENCH, hud: 1, ready: s => { s.hook.step(1, { interact: true }); }, each: (s, t) => { if (Math.abs(t - 3.2) < 0.017) s.hook.ui({ confirm: true }); } },
        { on: 'brew', setup: `${BENCH}; brew healing; wait 2`, look: () => ({ x: 3 * TILE, y: 5.2 * TILE, zoom: 1.5 }), each: s => { if (s.frame % 2 === 0) s.world.time.minutes++; } },
        { on: 'while', setup: 'day 4; unwild; area hill; clock 10:40; tp 16 13; face s; wait 2', keys: () => ({ y: 1 }), each: s => { if (s.frame % 2 === 0) s.world.time.minutes++; } },
      ],
      over: (s, i) => { if (i > 0) note(s, { x: W / 2, y: H - 60 }, clockText(s.world.time.minutes, 10), 1, { size: 40 }); },
    }),
    scene({
      say: 'You can grow what you need. Earth opens a plot on the hill, a seed goes in, and water keeps it going. By morning it is a day older.',
      cuts: [
        { setup: `${PLOTS}; tp 13.5 17.2; face n; wait 2`, keys: press(spell(56, ['earth'])), look: () => ({ x: 13.6 * TILE, y: 16.2 * TILE, zoom: 1.6 }) },
        { on: 'seed', setup: `${PLOTS}; plot 13 15 herb; plot 14 15 shroom; plot 12 15 herb; tp 13.5 17.2; face n; wait 2`, look: () => ({ x: 13.6 * TILE, y: 16.2 * TILE, zoom: 1.6 }), keys: press(spell(56, ['water', 'water'])) },
        { on: 'morning', setup: `${PLOTS}; clock 6:20; plot 13 15 herb 1; plot 14 15 shroom 1; plot 12 15 herb 1; tp 13.5 17.2; face n; wait 2`, look: () => ({ x: 13.6 * TILE, y: 16.2 * TILE, zoom: 1.6 }) },
        { on: 'older', setup: `${PLOTS}; clock 6:20; plot 13 15 herb 3; plot 14 15 shroom 3; plot 12 15 herb 3; tp 13.5 17.2; face n; wait 2`, look: () => ({ x: 13.6 * TILE, y: 16.2 * TILE, zoom: 1.6 }) },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'And the smith takes orders for the tower itself. Each upgrade is one row: what it costs, and what it changes.',
      cuts: [
        { setup: 'day 7; floors 3; gold 900; give firewood 10; give thorn 10; give shroom 6; give ore 20; give crystal 6; area town; tp 33.7 12.6; face n; clock 9:00; wait 2', keys: n => (n > 8 && n < 40 ? { y: -1 } : {}), hud: 1 },
        { on: 'orders', ready: s => { s.world.mage.x = 33.7 * TILE; s.world.mage.y = 11 * TILE; s.world.mage.dir = 'north'; s.hook.step(1, { interact: true }); }, hud: 1 },
        { on: 'upgrade', setup: 'day 7; floors 3; unwild; upgrade pot; wait 2; upgrade crystal; wait 2; area tower; clock 18:30; tp 5.6 6; face s; wait 2' },
      ],
      tail: 1.8,
      over: (s, i) => { if (i === 2) sheet(s, -40, 60, 'upgrades', UPGRADES.map(u => ({ text: u.name, right: `${u.gold} gold`, lit: ['pot', 'crystal'].includes(u.id) })), while_(s, ['row']), 330); },
    }),
  ],
};
