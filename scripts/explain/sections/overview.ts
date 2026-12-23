// "Overview": what the code is made of. Tab "Overview" of the shareable doc.
import featureList from '../../../src/features/content.ts?raw';
import { raidDay, note, press, scene, sheet, while_ } from '../cuts';
import type { Section } from '../section';
import { COLORS, H, W, type Shot } from '../shot';

/** The folders of src/features/, as the list there names them. */
const FOLDERS = [...featureList.matchAll(/from '\.\/(\w+)\/content'/g)].map(m => m[1] ?? '');

const TOWN = 'area town; teach; clock 17:10; tp 25 19; face n; wait 2';
const FIGHT = 'area forest; teach; clock 16:20; tp 25.5 11.8; face e; mana 100; monster bramble-imp 29.6 11.8; monster capling 30.4 13; wait 2';
const throwing = press({ 2: { lock: true }, 6: { rune: 0 }, 12: { cast: true }, 80: { rune: 1 }, 84: { rune: 0 }, 92: { cast: true }, 170: { rune: 3 }, 176: { cast: true } });

/** The three layers, laid as they stand: the engine and the rules side by side, the scenes across the top of both. */
function layers(s: Shot, k: { engine: number; rules: number; scenes: number }, lit: 'engine' | 'rules' | 'scenes', y = 452): void {
  const x = 230, wide = 820, high = 104, half = (wide - 20) / 2;
  const box = (on: number, left: number, top: number, w: number, name: string, says: string, now: boolean): void => {
    if (on <= 0) return;
    s.c.save(); s.c.globalAlpha = on;
    s.paper(left, top + (1 - on) * 30, w, high, now ? COLORS.gold : COLORS.cream);
    s.text(name, left + w / 2, top + 34 + (1 - on) * 30, { size: 36, title: true, align: 'center' });
    s.text(says, left + w / 2, top + 74 + (1 - on) * 30, { size: 25, align: 'center', color: COLORS.ink });
    s.c.restore();
  };
  box(k.engine, x, y + high + 16, half, 'engine', 'pictures  sound  keys', lit === 'engine');
  box(k.rules, x + half + 20, y + high + 16, half, 'rules', 'spells  villagers  monsters', lit === 'rules');
  box(k.scenes, x, y, wide, 'scenes', 'your keys in, the picture out', lit === 'scenes');
}

export const overview: Section = {
  id: 'overview', title: 'Overview', tab: 'Overview',
  pages: ['../ARCHITECTURE.md'],
  scenes: [
    scene({
      say: 'This is Spellhaven: a town, a tower, and the wilds around them. Here is how its code fits together, in one minute.',
      cuts: [
        { setup: TOWN, keys: n => (n < 60 ? { y: -1 } : { x: 1 }) },
        { on: 'tower', setup: 'area hill; teach; clock 17:20; tp 18.5 14.5; face n; wait 2', keys: () => ({ x: -1 }), look: () => ({ x: 17 * 32, y: 11 * 32, h: 60, zoom: 1.05 }) },
        { on: 'wilds', setup: FIGHT, keys: throwing, look: s => ({ x: s.world.mage.x + 60, y: s.world.mage.y, h: 14, zoom: 1.15 }) },
        { on: 'here', ready: s => { raidDay(s, 'clock 20:59; wait 90; wave 5; tp 14 13.6; face w; wait 800'); }, keys: throwing },
      ],
    }),
    scene({
      say: 'At the bottom is the engine. It knows about pictures, sounds, keys and the screen. It has never heard of a wizard.',
      cuts: [{ setup: TOWN, keys: n => (n % 200 < 100 ? { x: 1 } : { x: -1 }), look: (s, t) => ({ x: s.world.mage.x, y: s.world.mage.y, h: 20, zoom: 1.1 + t * 0.03 }) }],
      over: s => {
        layers(s, { engine: while_(s, ['engine']), rules: 0, scenes: 0 }, 'engine');
        const m = s.world.mage, k = while_(s, ['wizard']);
        s.ring(s.spot(m.x, m.y, 20), 70, k);
        note(s, { x: s.spot(m.x, m.y, 20).x, y: s.spot(m.x, m.y, 20).y - 112 }, '?', k, { size: 44 });
      },
    }),
    scene({
      say: 'Beside it are the rules, and they are the whole game: every spell, villager and monster. They never touch the screen, so a test can play the first week with no window open.',
      cuts: [
        { setup: FIGHT, keys: throwing, look: s => ({ x: s.world.mage.x + 60, y: s.world.mage.y, h: 14, zoom: 1.2 }) },
        { on: 'villager', setup: 'area town; clock 9:30; tp 24 14.6; face n; wait 2', look: () => ({ x: 24 * 32, y: 13.4 * 32, h: 20, zoom: 1.2 }) },
        { on: 'monster', setup: 'day 5; unwild; area hill; teach; clock 11:00; mana 999; tp 23 12.9; face ne; monster slag-golem 26 10.8; wait 2', keys: throwing, look: () => ({ x: 25 * 32, y: 12 * 32, h: 30, zoom: 1.2 }) },
        { on: 'test', ready: s => { raidDay(s, 'clock 20:59; wait 90; wave 3; wait 300'); }, speed: 3 },
      ],
      over: s => {
        layers(s, { engine: 1, rules: while_(s, ['rules']), scenes: 0 }, 'rules');
        // the screen goes dark, and the game goes on without it: its own clock, read from the World
        const k = while_(s, ['window']);
        if (k > 0) { s.c.globalAlpha = k; s.c.fillStyle = COLORS.night; s.c.fillRect(0, 0, W, H); s.c.globalAlpha = 1; layers(s, { engine: 1, rules: 1, scenes: 0 }, 'rules'); note(s, { x: W / 2, y: 250 }, `step ${s.world.step.toLocaleString('en-US')}`, k, { size: 54 }); }
      },
    }),
    scene({
      say: 'The scenes join the two. They hand your keys to the rules, then draw and play whatever comes back.',
      cuts: [{ setup: FIGHT, keys: throwing, look: s => ({ x: s.world.mage.x + 60, y: s.world.mage.y, h: -30, zoom: 1.2 }) }],
      over: s => { layers(s, { engine: 1, rules: 1, scenes: while_(s, ['scenes']) }, 'scenes'); },
    }),
    scene({
      say: 'Some parts bring everything of their own, such as the mine, or the mage queen. Each has one folder, and joins in through a few shared lists.',
      cuts: [
        { setup: 'day 5; grow; area town; teach; clock 10:00; tp 26 19; face n; wait 2', keys: () => ({ x: -1 }) },
        { on: 'mine', setup: 'day 6; floor 6; teach; mana 99; wait 40', keys: throwing },
        { on: 'mage', setup: 'day 7; teach; area hall', ready: s => { s.world.duel.met = true; s.hook.run('walk n 100; wait 150'); }, keys: press({ 1: { lock: true }, 3: { rune: 1 }, 8: { cast: true } }), look: s => ({ x: s.world.mage.x, y: s.world.mage.y, h: 60, zoom: 1.1 }) },
      ],
      over: s => { sheet(s, -40, 60, 'src/features/', FOLDERS.map(f => ({ text: `${f}/`, lit: (f === 'mine' && s.t > s.at('mine') && s.t < s.at('mage')) || (f === 'queen' && s.t > s.at('mage') && s.t < s.at('each')) || (s.t >= s.at('joins')) })), while_(s, ['own'])); },
    }),
    scene({
      say: 'So when something new arrives, it lands in one of these places. The other tabs take them one at a time.',
      tail: 1.6,
      cuts: [
        { setup: 'day 5; grow; build inn stone; build farmhouse stone; build smithy stone; townlevel 6; build bathhouse stone; unwild; area town; clock 10:00; tp 31 17.4; face s; wait 2', keys: n => (n < 50 ? { x: -1 } : { y: 1 }) },
        { on: 'other', setup: 'floors 3; area hill; teach; clock 19:40; tp 18.5 15; face n; wait 2', look: () => ({ x: 17 * 32, y: 11 * 32, h: 60, zoom: 1.05 }) },
      ],
      over: s => { const k = while_(s, 0.2, ['other']); layers(s, { engine: k, rules: k, scenes: k }, 'rules'); },
    }),
  ],
};
