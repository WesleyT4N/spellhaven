// "Stand-ins and gaps": what is not finished yet, as docs/architecture/not-here-yet.md lists it. Tab "Stand-ins and gaps".
import { TILE } from '../../../src/game/area';
import { near, note, press, raidDay, scene, sheet, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

const TOWN = 'day 1; area town; clock 9:30';
const caption = (s: Shot, words: string, on: readonly [string, number?], off?: readonly [string, number?], y = H - 66): void => { note(s, { x: W / 2, y }, words, while_(s, on, off), { size: 36 }); };

export const standIns: Section = {
  id: 'stand-ins', title: 'Stand-ins and gaps', tab: 'Stand-ins and gaps',
  pages: ['not-here-yet.md'],
  scenes: [
    scene({
      say: 'Not everything is finished, and the docs say so plainly. Here is what is still missing.',
      cuts: [{ setup: `${TOWN}; tp 24 18; face n; wait 2`, keys: n => (n < 70 ? { y: -1 } : { x: 1 }) }],
      tail: 1.1,
    }),
    scene({
      say: 'The people. Villagers have no portraits. Nobody stands behind the stall. And the travellers who open the bathhouse and the gate just stand where they are.',
      cuts: [
        { setup: `${TOWN}; tp 21.3 13.6; face n; wait 2`, ready: s => { s.hook.step(1, { interact: true }); }, hud: 1, look: (s, t) => ({ x: s.world.mage.x - 330, y: s.world.mage.y + 190, zoom: 1 + Math.min(1, t) * 0.7 }) },
        { on: 'nobody', setup: `${TOWN}; tp 28.8 13; face n; wait 2`, look: () => ({ x: 28.8 * TILE, y: 11.6 * TILE, h: 20, zoom: 1.9 }) },
        { on: 'travellers', setup: 'day 5; grow; build inn stone; build farmhouse stone; build smithy stone; build cottage stone; build bathhouse stone; build waygate stone; area town; clock 10:00; tp 38.8 18.4; face w; wait 4', look: () => ({ x: 39 * TILE, y: 16.6 * TILE, h: 20, zoom: 1.2 }) },
      ],
      over: s => { caption(s, 'the picture is their standing sprite', ['portraits'], ['nobody'], 66); caption(s, 'no keeper yet', ['stall'], ['travellers']); },
      tail: 1.5,
    }),
    scene({
      say: 'The monsters. They only ever face the front, and a raid appears at the gates, instead of walking in from far away.',
      cuts: [
        { setup: 'area forest; teach; clock 11:00; tp 25.5 11.8; face e; mana 100; monster capling 29 11.8; monster bramble-imp 29.6 13; wait 2', keys: press(spell(60, ['fire']), n => (n > 100 ? { x: -0.6, y: 0.5 } : {})), look: s => ({ x: s.world.mage.x + 60, y: s.world.mage.y, h: 14, zoom: 1.6 }) },
        { on: 'raid', ready: s => { raidDay(s, 'clock 20:59; tp 14 13.6; face w; wait 90; wave 3'); }, speed: 1.5, look: () => ({ x: 9 * TILE, y: 13.4 * TILE, zoom: 1.15 }) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'The mine. From floor six down, it borrows its look and its monsters from the floors above.',
      cuts: [
        { setup: 'day 4; teach; floor 2; mana 999; wait 4', ready: s => { near(s, ['rubble-mite', 3, 0.6], ['drip-slime', -2.6, 1.2]); }, speed: 0.5 },
        { on: 'six', setup: 'day 4; teach; floor 7; mana 999; wait 4', ready: s => { near(s, ['rubble-mite', 3, 0.6], ['drip-slime', -2.6, 1.2]); }, speed: 0.5 },
      ],
      over: (s, i) => { note(s, { x: W / 2, y: H - 66 }, i === 0 ? 'floor 2' : 'floor 7', 1, { size: 36 }); },
      tail: 1.5,
    }),
    scene({
      say: 'The days. After the first week they go on, with a raid every third night, and suppers once the queen is gone, but not much else that is new. And on Android, the back button does nothing.',
      cuts: [
        { setup: 'day 8; area town; clock 17:00; tp 24 17.4; face n; wait 2', hud: 1, keys: n => (n < 60 ? { y: -1 } : { x: -1 }) },
        { on: 'suppers', setup: 'day 8; teach; supper later; area hill; clock 17:10; wait 2; clock 18:00; wait 2; area town; tp 27 19.4; face n; wait 2', look: () => ({ x: 27 * TILE, y: 15.6 * TILE, zoom: 1.2 }) },
        { on: 'android', setup: 'day 8; area town; clock 10:00; tp 24 17.4; face n; wait 2', ready: s => { const { h } = s.hook.screen(); s.hook.holdFinger({ x: h * 0.3, y: h * 0.72 }, { x: h * 0.3, y: h * 0.66 }); }, hud: 1 },
      ],
      over: s => { sheet(s, 40, 170, 'raid nights', [4, 7, 10, 13, 16].map(d => ({ text: `day ${d}` })), while_(s, ['raid'], ['suppers']), 230); },
      tail: 1.6,
    }),
    scene({
      say: 'When one of these arrives, it leaves this list, and gets a section of its own.',
      cuts: [{ setup: 'day 5; teach; area hall; mana 999; tp 11 9.3; face n', look: (_, t) => ({ x: 11 * TILE, y: 6.6 * TILE, h: 30, zoom: 1.1 + t * 0.05 }) }],
      over: s => { caption(s, 'the mage queen left it, and so did supper', ['leaves']); },
      tail: 1.9,
    }),
  ],
};
