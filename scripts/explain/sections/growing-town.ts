// "The growing town": huts to stone houses, the travellers, and what a finished building does. Tab of the same name.
import { TILE } from '../../../src/game/area';
import { alone, note, press, scene, settle, spells, strip, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W } from '../shot';

const HUTS = 'day 4; teach; mana 999; grow; area town; clock 9:30', DONE = `${HUTS}; build inn stone; build farmhouse stone; build smithy stone; build cottage stone; build bathhouse stone; build waygate stone; unwild; floors 3`;
const on = (tx: number, ty: number, zoom: number, slide = 0) => (_: unknown, t: number): { x: number; y: number; h: number; zoom: number } => ({ x: tx * TILE + t * slide, y: ty * TILE, h: 0, zoom });

export const growingTown: Section = {
  id: 'growing-town', title: 'The growing town', tab: 'The growing town',
  pages: ['growing-town.md'],
  scenes: [
    scene({
      say: 'The town starts small. The homes are wooden huts, the tower is a ruin, and the hill has gone wild.',
      cuts: [
        { setup: `${HUTS}; tp 22.5 14.2; face n; wait 2`, look: on(22.5, 12, 1.15) },
        { on: 'huts', setup: `${HUTS}; tp 16 25; face n; wait 2`, look: on(16, 22.6, 1.4) },
        { on: 'tower', setup: 'day 4; grow; floors 0; area hill; clock 9:30; tp 16 13.4; face n; wait 2', ready: alone, look: on(16, 10.6, 1.15) },
        { on: 'wild', setup: 'day 4; grow; floors 0; area hill; clock 9:30; tp 17.4 17; face s; wait 2', ready: alone, look: on(17.4, 16.4, 1.35) },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'Finish requests, and a load of stone arrives. You choose whose home it goes to.',
      cuts: [
        { setup: `${HUTS}; townlevel 2; tp 26.6 19; face n; wait 2`, look: on(26.6, 17, 1.6) },
        { on: 'choose', setup: `${HUTS}; townlevel 2; tp 26.6 18.3; face n; wait 2`, hud: 1, keys: press({ 1: { interact: true } }), each: (s, t) => { if (t > 1.2 && t < 1.23 || t > 2 && t < 2.03) s.hook.ui({ down: true }); } },
      ],
      tail: 2.2,
    }),
    scene({
      say: 'Then you build it yourself, with spells. Earth raises the walls, one course at a time, and wind lifts the roof on.',
      cuts: [{ setup: `${HUTS}; build farmhouse 0; tp 16 24.6; face n; wait 2`, look: on(16, 22.4, 1.45), keys: press(spells([95, 'earth'], [170, 'earth'], [245, 'earth'], [360, 'wind'])) }],
      over: s => { strip(s, [{ on: ['earth'], text: 'earth' }, { on: ['wind'], text: 'wind' }]); },
      tail: 2.6,
    }),
    scene({
      say: 'Travellers come to stay. One opens a bathhouse. One builds a gate that takes you to the hill, the beach, the mountain or the forest.',
      cuts: [
        { setup: `${HUTS}; build inn stone; build farmhouse stone; build smithy stone; build cottage stone; townlevel 6; area forest; wait 4; area town; tp 29.6 17.4; face n; wait 20`, look: on(29.6, 15.8, 1.6) },
        { on: 'bathhouse', setup: `${DONE}; area town; tp 36.2 19.6; face e; wait 2`, look: on(36, 18.4, 1.45), keys: press(spells([4, 'water'], [50, 'fire'])) },
        { on: 'gate', setup: `${DONE}; area town; tp 43 18.8; face n; wait 2`, look: on(43, 17.2, 1.5), keys: n => ({ ...press(spells([6, 'fire'], [66, 'water'], [126, 'earth'], [186, 'wind']))(n), ...(n > 262 ? { y: -1 } : {}) }) },
      ],
      over: (s, i) => { if (i === 2) note(s, { x: W / 2, y: H - 70 }, s.world.town.way === null ? 'the way gate' : `to the ${{ fire: 'hill', water: 'beach', earth: 'mountain', wind: 'forest' }[s.world.town.way]}`, 1, { size: 40 }); },
      tail: 1.9,
    }),
    scene({
      say: 'A finished building wakes up for the right spell. Light the inn\'s hearth, and there is a feast. Water the farmhouse, and every plot is wet.',
      cuts: [
        { setup: `${DONE}; area town; tp 36.5 11.4; face n; wait 2`, look: on(36.5, 9.6, 1.35), keys: press(spells([20, 'fire'])) },
        { on: 'light', setup: `${DONE}; area town; tp 22.5 12.4; face n; wait 2`, look: on(22.5, 11, 1.4), keys: press(spells([4, 'fire'])) },
        { on: 'water', setup: `${DONE}; plot 13 14 herb 2; plot 14 14 shroom 2; plot 12 14 herb 3; plot 13 15 shroom 1; plot 14 15 herb 2; area town; tp 16 24.4; face n; wait 2`, look: on(16, 22.6, 1.4), keys: press(spells([4, 'water'])) },
        { on: 'plot', ready: s => { settle(s, false); s.hook.run('area hill; tp 13.5 16.9; face n; wait 2'); alone(s); }, look: on(13.6, 15.4, 1.6) },
      ],
      over: s => { note(s, { x: W / 2, y: H - 70 }, 'full health, and everyone likes you more', while_(s, ['feast'], ['water']), { size: 34 }); },
      tail: 1.9,
    }),
  ],
};
