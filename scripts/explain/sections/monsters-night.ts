// "Monsters and defense night": how a monster thinks and hits, and the raids. Tab "Monsters and defense night" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { near, press, raidDay, scene, spell, strip } from '../cuts';
import type { Section } from '../section';
import type { Shot } from '../shot';

const GLADE = 'day 2; area forest; teach; clock 11:00; mana 999; tp 25.5 11.8; face e; wait 2';
const foe = (s: Shot): { state: string; x: number; y: number } | undefined => s.world.areas[s.world.mage.area]?.actors.find(a => a.id.startsWith('dev:'));

export const monstersNight: Section = {
  id: 'monsters-night', title: 'Monsters and defense night', tab: 'Monsters and defense night',
  pages: ['monsters.md', 'defense-night.md', 'hit-feel.md'],
  scenes: [
    scene({
      say: 'Every monster is one row in a table, and they all think the same way. It stands, it notices you, it comes closer, it strikes, and it rests.',
      cuts: [
        { setup: `${GLADE}; calm`, ready: s => { near(s, ['bramble-imp', 4, 0], ['capling', 3.4, -1.4], ['dusk-moth', 5, 1]); }, look: () => ({ x: 27.6 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.35 }) },
        { on: 'stands', setup: `${GLADE}; calm`, ready: s => { near(s, ['bramble-imp', 4, 0]); }, look: () => ({ x: 27.6 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.35 }) },
        { on: 'notices', ready: s => { s.hook.run('calm off'); }, speed: 0.75, look: () => ({ x: 27.6 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.35 }) },
      ],
      over: s => { strip(s, [{ on: ['stands'], text: 'stand' }, { on: ['notices'], text: 'notice' }, { on: ['comes'], text: 'chase' }, { on: ['strikes'], text: 'strike' }, { on: ['rests'], text: 'rest' }]); },
    }),
    scene({
      say: 'None of them hits without a warning. First it winds up, and that is your moment to step aside.',
      cuts: [{ setup: GLADE, ready: s => { near(s, ['bark-ram', 2.6, 0]); }, speed: s => (foe(s)?.state === 'windup' ? 0.45 : 1), look: () => ({ x: 26.2 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.6 }), keys: aside() }],
      over: s => { const f = foe(s); if (f?.state === 'windup') s.ring(s.spot(f.x, f.y, 22), 92, 1); },
      tail: 1.8,
    }),
    scene({
      say: 'A good hit stops the whole world for a few steps, and the screen gives a kick. The bigger the blow, the longer the stop.',
      cuts: [
        { setup: `${GLADE}; calm`, ready: s => { near(s, ['bark-ram', 2.6, 0], ['bark-ram', 3.2, 1]); }, keys: press({ ...spell(20, ['fire']), ...spell(130, ['wind', 'wind']) }), speed: 0.8, look: () => ({ x: 27 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.5 }) },
        { on: 'bigger', setup: `${GLADE}; calm`, ready: s => { near(s, ['bark-ram', 2.6, 0], ['capling', 3.2, 0.9]); }, keys: press(spell(1, ['fire', 'fire'])), speed: 0.7, look: () => ({ x: 27 * TILE, y: 11.8 * TILE, h: 14, zoom: 1.5 }) },
      ],
    }),
    scene({
      say: 'Every third night, at nine, they come for the town. Claw prints on the roads show the way they will take, so you know where to set your defenses.',
      cuts: [
        { ready: s => { raidDay(s, 'clock 20:59; tp 28 15.4; face w; wait 200; wave 3; wait 300'); }, speed: 1.2, look: (_, t) => ({ x: 25 * TILE, y: (13.4 + Math.min(2, t * 0.3)) * TILE, zoom: 1 }) },
        { on: 'Claw', ready: s => { raidDay(s, 'clock 12:00; give barrier 2; tp 32 13.6; face e; wait 2; hold barrier; wait 30'); }, look: (_, t) => ({ x: (28 + Math.min(4, t * 1.2)) * TILE, y: 14 * TILE, zoom: 1 }) },
        // the prints bend round the dome's ring as it is set down
        { on: 'set', keys: press({ 1: { cast: true } }), look: () => ({ x: 32 * TILE, y: 14 * TILE, zoom: 1 }) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'Traps, frost and domes stand in their way, and a boss leads every raid. Hold the door until the end, and the town is safe.',
      cuts: [
        { ready: s => { raidDay(s, 'give trap 3; give ward 2; give barrier 2; clock 20:40; tp 29.6 14.4; face e; place trap; wait 4; tp 31.4 16; face e; place ward; wait 4; tp 34 14.6; face e; place barrier; clock 20:59; tp 27 14; face e; wait 200; wave 4; wait 420'); }, speed: 1.2, look: () => ({ x: 32 * TILE, y: 14 * TILE, zoom: 1.15 }) },
        { on: 'boss', ready: s => { raidDay(s, 'clock 20:59; wait 90; wave 5; tp 14 13.6; face w; wait 800'); }, keys: press({ 4: { lock: true }, ...spell(10, ['water', 'water'], 'bolt'), ...spell(80, ['water', 'water'], 'bolt'), ...spell(150, ['water', 'water'], 'bolt') }) },
        { on: 'town', setup: 'day 7; area town; clock 7:00; tp 24 17; face n; wait 2' },
      ],
      tail: 1.6,
    }),
  ],
};

/** Step out of the way as the blow winds up, once. */
function aside(): (n: number) => { x?: number; y?: number; dodge?: boolean } { return n => (n >= 96 && n < 140 ? { y: -1, x: -0.4, dodge: n === 96 } : {}); }
