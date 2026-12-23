// "The way down": the light on the seal, the seal opening, the rest of her story, and the old stair. Tab of the same name.
import { sealAt } from '../../../src/features/descent/rules/stair';
import { TILE } from '../../../src/game/area';
import { UPGRADES } from '../../../src/game/data/upgrades';
import { areaHere } from '../../../src/game/here';
import { alone, note, scene, while_ } from '../cuts';
import type { Section } from '../section';
import { H, type Shot } from '../shot';

const FINISHED = `floors 3; unwild; teach; ${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}`;
/** The fifth floor is laid out anew each time: the sixth has the seal in the middle of the map. */
const SEAL = `day 5; teach; way 0; ${Array.from({ length: 6 }, () => 'floor 5').join('; ')}; mana 999`;
const HALL = 'day 5; teach; way 1; area hall; siege on; mana 999';
/** The camera on the seal, or on the stair under it. */
const onSeal = (zoom: number, dx = 0) => (s: Shot): { x: number; y: number; h: number; zoom: number } => { const p = sealAt(areaHere(s.world)); return { x: p.x + dx, y: p.y, h: 16, zoom }; };
/** He stands below the seal, facing it. */
function beforeSeal(s: Shot, away: number): void {
  const p = sealAt(areaHere(s.world)), m = s.world.mage;
  alone(s);
  m.x = p.x; m.y = p.y + away; m.dir = 'north';
}
/** He has just put his hand on it, and she has come. */
function sheTalks(s: Shot): void {
  beforeSeal(s, 36);
  s.hook.step(1, { interact: true });
  for (let n = 0; n < 400 && s.hook.overlays() === 0; n++) s.hook.step(1);
}

export const wayDown: Section = {
  id: 'way-down', title: 'The way down', tab: 'The way down',
  pages: ['the-way-down.md'],
  scenes: [
    scene({
      say: 'When the tower\'s spire is lit, its light doesn\'t stay on the hill. It points to the mine, and a marker shows you the way.',
      cuts: [
        { setup: `day 5; ${FINISHED}; weather clear; light 4; area hill; clock 19:30; tp 16 12.2; face s; wait 2`, ready: alone, look: () => ({ x: 16 * TILE, y: 6 * TILE, h: 60, zoom: 1 }) },
        { on: 'points', setup: 'day 5; teach; way 0; area mountain; clock 18:40; tp 20.6 10; face n; wait 2', ready: s => { alone(s); s.hook.step(60); }, keys: n => (n > 60 && n < 130 ? { y: -1 } : {}), look: () => ({ x: 20.6 * TILE, y: 7 * TILE, h: 20, zoom: 1.35 }) },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'Down on floor five, it falls on the seal you mended. Put your hand on it, and it opens.',
      cuts: [
        { setup: SEAL, ready: s => { beforeSeal(s, 74); }, look: onSeal(1.3), keys: n => (n > 130 && n < 158 ? { y: -1 } : {}) },
        { on: 'hand', setup: SEAL, ready: s => { beforeSeal(s, 36); }, look: onSeal(1.6), keys: n => (n === 40 ? { interact: true } : {}), speed: (_, t) => (t > 2.2 ? 0 : 1) },
      ],
      tail: 1.2,
    }),
    scene({
      say: 'The last mage appears once more, and tells you the rest of her story.',
      cuts: [
        { setup: SEAL, ready: sheTalks, hud: 1 },
        { on: 'tells', each: (s, t) => { if (Math.round(t * 30) === 1) for (let n = 0; n < 2; n++) s.hook.ui({ confirm: true }); }, hud: 1 },
      ],
      tail: 2.4,
    }),
    scene({
      say: 'Under the seal is an old stair. From then on it stands in the mine, and out on the mountain too, so nobody has to walk the mine twice.',
      cuts: [
        { setup: `${SEAL}; way 1`, ready: s => { beforeSeal(s, 60); }, look: onSeal(1.7) },
        { on: 'mountain', setup: 'day 5; teach; way 1; area mountain; clock 10:00; tp 12.1 8.6; face n; wait 2', ready: alone, look: () => ({ x: 12.1 * TILE, y: 6 * TILE, h: 16, zoom: 1.4 }), keys: n => (n > 20 && n < 60 ? { y: -1 } : {}) },
      ],
      over: (s, i) => { note(s, { x: 220, y: H - 70 }, i === 0 ? 'mine, floor 5' : 'mountain', i === 0 ? while_(s, ['mine']) : 1, { size: 36 }); },
      tail: 1.6,
    }),
    scene({
      say: 'It leads straight down to the queen\'s hall. There is nothing in between. Only the door, and her.',
      cuts: [
        { setup: 'day 5; teach; way 1; siege on; area mountain; clock 10:00; tp 12.1 7.4; face n; wait 2', ready: alone, look: () => ({ x: 12.1 * TILE, y: 6 * TILE, h: 16, zoom: 1.5 }), keys: () => ({ y: -1 }) },
        { on: 'hall', setup: HALL, look: () => ({ x: 11 * TILE, y: 10.4 * TILE, zoom: 1.05 }), keys: n => (n > 30 && n < 70 ? { y: -1 } : {}) },
        { on: 'her', setup: `${HALL}; tp 11 9.3; face n`, look: () => ({ x: 11 * TILE, y: 6 * TILE, h: 30, zoom: 1.3 }) },
      ],
      tail: 2,
    }),
  ],
};
