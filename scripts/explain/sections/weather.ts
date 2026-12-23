// "The weather": the skies, what each does to both sides, and the stormglass. Tab "The weather" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { UPGRADES } from '../../../src/game/data/upgrades';
import { forecast } from '../../../src/game/sky';
import { near, note, press, raidDay, scene, sheet, spell, strip, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

const PLOTS = 'plot 13 15 herb 2; plot 14 15 shroom 2; plot 12 15 herb 3; plot 13 16 shroom 1; plot 14 16 herb 2';
const FOREST = 'day 4; wait 2; teach; mana 999; area forest; clock 11:00; tp 25.5 11.8; face e';
const GLASS = `day 5; wait 2; teach; mana 999; floors 3; ${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}; area tower-top; clock 16:00; tp 4.7 5.6; face n; weather clear; forecast clear; mana 999; wait 2`;
const beside = (s: Shot): { x: number; y: number; h: number; zoom: number } => ({ x: s.world.mage.x + 50, y: s.world.mage.y, h: 14, zoom: 1.5 });
const NAMES = { clear: 'clear', rain: 'rain', fog: 'fog', storm: 'a storm' } as const;

export const weather: Section = {
  id: 'weather', title: 'The weather', tab: 'The weather',
  pages: ['weather.md'],
  scenes: [
    scene({
      say: 'Each day has one sky: clear, rain, fog or a thunderstorm. It is rolled a day ahead, so tomorrow\'s is already decided.',
      cuts: [
        { setup: 'day 4; wait 2; area town; clock 11:00; tp 24 17; face n; weather clear; forecast rain; wait 120' },
        { on: 'rain', setup: 'day 4; wait 2; area town; clock 11:00; tp 24 17; face n; weather rain; wait 240' },
        { on: 'fog', setup: 'day 4; wait 2; area town; clock 11:00; tp 24 17; face n; weather fog; wait 240' },
        { on: 'thunderstorm', setup: 'day 4; wait 2; area town; clock 11:00; tp 24 17; face n; weather storm; wait 240' },
        { on: 'ahead', setup: 'day 4; wait 2; area town; clock 11:00; tp 24 17; face n; weather clear; forecast rain; wait 120' },
      ],
      over: (s, i) => { note(s, { x: W / 2, y: H - 70 }, i === 4 ? `tomorrow: ${NAMES[forecast(s.world)]}` : NAMES[s.world.weather.today], i === 0 ? while_(s, ['clear']) : i === 4 ? while_(s, ['tomorrow\'s']) : 1, { size: 40 }); },
      tail: 1.6,
    }),
    scene({
      say: 'Rain waters every plot and fills every ditch. It puts fires out, too, and makes fire spells weaker.',
      cuts: [
        { setup: `day 4; wait 2; teach; unwild; floors 3; area hill; clock 9:00; ${PLOTS}; tp 13.5 17.9; face n; weather rain; wait 200`, look: () => ({ x: 13.6 * TILE, y: 16.4 * TILE, zoom: 1.6 }) },
        { on: 'fires', setup: `${FOREST}; weather rain; wait 200`, ready: s => { near(s, ['bramble-imp', 3.4, 0]); s.world.monsters.calm = true; }, look: beside, keys: press({ 1: { lock: true }, ...spell(6, ['fire']), ...spell(80, ['fire']) }) },
      ],
      over: s => { note(s, { x: W / 2, y: H - 70 }, 'fire: 40% less damage', while_(s, ['weaker']), { size: 36 }); },
      tail: 1.9,
    }),
    scene({
      say: 'Fog halves how far anyone can see, and the raiders come more slowly. A spell from out of sight hits harder.',
      cuts: [
        { setup: `${FOREST}; weather fog; wait 260`, ready: s => { near(s, ['bramble-imp', 4.6, 0], ['capling', -4.4, 0.4]); } },
        { on: 'raiders', ready: s => { raidDay(s, 'wait 2; weather fog; clock 20:59; wait 90; wave 5; tp 14 13.6; face w; wait 800'); } },
        { on: 'spell', setup: `${FOREST}; weather fog; wait 260`, ready: s => { near(s, ['bramble-imp', 4.2, 0]); s.world.monsters.calm = true; }, look: beside, keys: press({ 1: { lock: true }, ...spell(6, ['wind']), ...spell(76, ['wind']) }) },
      ],
      over: s => { note(s, { x: W / 2, y: H - 70 }, 'unseen: half as hard again', while_(s, ['harder']), { size: 36 }); },
      tail: 1.9,
    }),
    scene({
      say: 'In a storm, a mark on the ground shows where lightning will fall. It hurts monsters and mage alike.',
      cuts: [{ ready: s => { raidDay(s, 'wait 2; weather storm; clock 20:59; wait 90; wave 5; tp 15 14; face w; wait 780'); }, keys: press({ ...spell(40, ['water', 'water'], 'bolt'), ...spell(150, ['earth', 'wind']), ...spell(270, ['water', 'water'], 'bolt') }) }],
      tail: 2,
    }),
    scene({
      say: 'Late in the game you get the stormglass. Cast into it, and tomorrow is yours. Water makes rain. Water and wind, a storm. Water and fire, fog.',
      cuts: [
        { setup: GLASS, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 30, zoom: 1.5 }) },
        { on: 'water', setup: GLASS, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 30, zoom: 1.6 }), keys: press(spell(1, ['water'])) },
        { on: 'water', nth: 2, setup: GLASS, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 30, zoom: 1.6 }), keys: press(spell(1, ['water', 'wind'], 'bolt')) },
        { on: 'water', nth: 3, setup: GLASS, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 30, zoom: 1.6 }), keys: press(spell(1, ['water', 'fire'], 'bolt')) },
      ],
      over: (s, i) => { if (i > 0) strip(s, [{ on: ['water', i], text: ['', 'water', 'water + wind', 'water + fire'][i] ?? '' }, { on: [['', 'rain', 'storm', 'fog'][i] ?? '', 1], text: ['', 'rain', 'a storm', 'fog'][i] ?? '' }]); },
      tail: 2,
    }),
    scene({
      say: 'The weather rolls dice of its own, so a clear day plays exactly as it did before there was any weather.',
      cuts: [{ setup: 'day 4; wait 2; area town; clock 9:00; tp 24 19; face n; weather clear; wait 2', keys: n => (n > 30 && n < 150 ? { y: -1 } : n > 200 && n < 300 ? { x: 1 } : {}) }],
      over: s => { sheet(s, -50, 60, 'dice', [{ text: 'world.rng', right: 'the game' }, { text: 'world.weather.rng', right: 'the weather', lit: true }], while_(s, ['dice'])); },
      tail: 1.8,
    }),
  ],
};
