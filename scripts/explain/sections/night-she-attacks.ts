// "The night she attacks": the look in on the town as it begins, how it holds, the morning after. Tab of the same name.
import { TILE } from '../../../src/game/area';
import { clockText } from '../../../src/game/calendar';
import { INN_SHIELD } from '../../../src/game/defense/state';
import { alone, note, scene, while_ } from '../cuts';
import { Fight, GOOD } from '../duel';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

const HALL = 'day 5; teach; way 1; clock 20:30; area hall; siege on; mana 999';
const fight = new Fight();
/** Down the stair and into the first look in on the town, on to one of its lines. */
function lookIn(s: Shot, line: number, on: number): void {
  s.hook.reset(1);
  s.hook.run('day 5; teach; way 1; siege before; area mountain; clock 18:00; tp 12.1 7.4; face n; mana 999');
  for (let n = 0; n < 900 && s.hook.overlays() === 0; n++) s.hook.step(1, n < 200 ? { y: -1 } : {});
  s.hook.step(60);
  for (let n = 0; n < line; n++) { s.hook.ui({ confirm: true }); s.hook.ui({ confirm: true }); s.hook.step(40); }
  s.hook.step(on);
}
/** She is beaten and he walks out of her hall, into the other look in. */
function lookBack(s: Shot): void {
  s.hook.reset(1);
  s.hook.run('day 5; teach; way 1; area hall; siege won; tp 11 14.4; face s; mana 999');
  for (let n = 0; n < 900 && s.hook.overlays() === 0; n++) s.hook.step(1, n < 200 ? { y: 1 } : {});
  s.hook.step(90);
}
const DAWN = 'day 5; teach; way 1; siege dawn; clock 6:20';

export const nightSheAttacks: Section = {
  id: 'night-she-attacks', title: 'The night she attacks', tab: 'The night she attacks',
  pages: ['the-last-attack.md'],
  scenes: [
    scene({
      say: 'While you are down in the queen\'s hall, all her monsters are at the town.',
      cuts: [
        { ready: s => { fight.open(s, 2, w => w.duel.act === 'warn' && w.duel.actT === 30, GOOD, HALL); }, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 50, zoom: 1.1 }), keys: fight.keys },
        { on: 'monsters', ready: s => { lookIn(s, 0, 20); }, shown: true },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'You see it begin. They gather at the gate, the shield opens over the inn, and nothing gets through.',
      cuts: [
        { ready: s => { lookIn(s, 0, 0); }, shown: true },
        { on: 'shield', ready: s => { lookIn(s, 1, 10); }, shown: true },
        { on: 'nothing', ready: s => { lookIn(s, 2, 60); }, shown: true },
      ],
      tail: 2.6,
    }),
    scene({
      say: 'The town is never in danger. The clock stands still, however long you take, and all you notice is a thud in the rock above you.',
      cuts: [
        { ready: s => { lookIn(s, 2, 200); }, shown: true },
        { on: 'clock', setup: HALL, ready: s => { fight.open(s, 2, w => w.duel.act === 'warn' && w.duel.actT === 30, GOOD, HALL); }, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 40, zoom: 1.15 }), keys: fight.keys },
        { on: 'notice', ready: s => {
          // the time to the first thud is counted, and then he waits again until a moment before it
          const wait = (steps: number): number => {
            s.hook.reset(1); s.hook.run(`${HALL}; tp 11 11.4; face n`); s.world.duel.met = true;
            const thuds = (): number => s.hook.audio().log.filter(e => e.kind === 'sfx' && /thud/.test(e.path)).length, was = thuds();
            let n = 0;
            while (n < steps && thuds() === was) { s.hook.step(1); n++; }
            return n;
          };
          wait(wait(1400) - 34);
        }, look: s => ({ x: s.world.mage.x, y: s.world.mage.y, h: 24, zoom: 1.5 }) },
      ],
      over: (s, i) => { if (i === 1) note(s, { x: W / 2, y: H - 70 }, `the clock stands at ${clockText(s.world.time.minutes)}`, while_(s, ['stands']), { size: 36 }); },
      tail: 1.6,
    }),
    scene({
      say: 'When she is gone, so are they. You come up on the mountain, and it is morning.',
      cuts: [
        { ready: lookBack, shown: true, each: (s, t) => { if (Math.round(t * 30) === 34) { s.hook.ui({ confirm: true }); s.hook.ui({ confirm: true }); } }, speed: 2 },
        { on: 'mountain', setup: `${DAWN}; area mountain; tp 12.1 6.8; face s; mana 999; wait 2`, ready: alone, look: s => ({ x: s.world.mage.x + 30, y: s.world.mage.y, zoom: 1.1 }), keys: n => (n > 30 ? { y: 0.7, x: 0.7 } : {}) },
      ],
      tail: 2,
    }),
    scene({
      say: 'Everyone is still inside, under the shield. Walk up to it, and it comes down, and they come out one by one.',
      cuts: [
        { setup: `${DAWN}; area town; tp 24 21; face n; wait 2`, ready: s => { s.world.mage.x = INN_SHIELD.x; s.world.mage.y = INN_SHIELD.y + 192; }, look: () => ({ x: INN_SHIELD.x, y: INN_SHIELD.y + 40, zoom: 1.05 }) },
        { on: 'walk', look: () => ({ x: INN_SHIELD.x, y: INN_SHIELD.y + 40, zoom: 1.1 }), keys: () => ({ y: -1 }) },
        { on: 'out', keys: () => ({}), speed: 1.6, look: () => ({ x: INN_SHIELD.x, y: INN_SHIELD.y + 50, zoom: 1.35 }) },
      ],
      tail: 3,
    }),
    scene({
      say: 'And the raids are over for good. From then on, every third evening, there is supper in the square instead.',
      cuts: [
        { setup: 'day 7; teach; area town; clock 20:30; tp 24 17.4; face n; wait 2', keys: n => (n < 50 ? { y: -1 } : { x: -1 }) },
        { on: 'supper', setup: 'day 8; teach; way 1; mana 999; supper first; area hill; clock 17:10; wait 2; clock 18:00; wait 2; area town; tp 27 19.4; face n; wait 2', look: () => ({ x: 27 * TILE, y: 15.6 * TILE, zoom: 1.25 }) },
      ],
      tail: 2,
    }),
  ],
};
