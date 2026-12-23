// "Assets": a drawing a file, how they are packed, the ground, models and standing people, the light, and the asset lab. Tab "Assets".
import { TILE } from '../../../src/game/area';
import { keysOf } from '../../../src/guards';
import { scene, strip, while_ } from '../cuts';
import type { Screen, Section } from '../section';
import { COLORS, ease, H, mix, type Shot } from '../shot';

const TOWN = 'area town; clock 10:00; tp 24 17; face n; wait 2';
const MODEL_TURNS = 44, WALK = 16;
const frames = (name: string, n: number, at: (i: number) => Screen): Record<string, Screen> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}${i}`, at(i)]));
/** The packed pictures, and the corner of each that is shown: where it starts and how wide it is. */
const PACKS = { people: { x: 440, y: 1040, w: 420 }, monsters: { x: 0, y: 0, w: 520 }, props: { x: 0, y: 0, w: 900 }, ui: { x: 0, y: 0, w: 1000 } } as const;

/** One drawing on a card of its own, as big as its pixels allow, over the name of its file. */
function card(s: Shot, picture: string, part: { x: number; y: number; w: number; h: number }, x: number, name: string, k: number): void {
  if (k <= 0) return;
  const wide = 340, high = 400, y = mix(H + 20, 130, k), big = 5;
  s.paper(x, y, wide, high);
  s.c.imageSmoothingEnabled = false;
  s.c.save(); s.c.beginPath(); s.c.rect(x + 14, y + 14, wide - 28, high - 86); s.c.clip();
  const img = s.screens.get(picture);
  if (img) s.c.drawImage(img, part.x, part.y, part.w, part.h, x + wide / 2 - part.w * big / 2, y + (high - 70) / 2 - part.h * big / 2 + 6, part.w * big, part.h * big);
  s.c.restore();
  s.c.imageSmoothingEnabled = true;
  s.text(name, x + wide / 2, y + high - 36, { size: 26, align: 'center' });
}
/** The asset lab's own page, as a window over the game. */
function lab(s: Shot, name: string, k = 1): void { s.c.save(); s.c.globalAlpha = k; s.screen(name); s.c.restore(); }

export const assets: Section = {
  id: 'assets', title: 'Assets', tab: 'Assets',
  pages: ['assets.md', 'hd-stage.md', 'ink-outlines.md', 'ground-shadows.md', 'sound.md', 'asset-lab.md'],
  scenes: [
    scene({
      screens: { maren: { page: 'file', path: 'assets/villagers/maren/idle.png' }, capling: { page: 'file', path: 'assets/monsters/capling/idle.png' }, herb: { page: 'file', path: 'assets/plants/herb.png' } },
      say: 'The people, the monsters and the plants in the game are small drawings, each kept in a file of its own.',
      cuts: [{ setup: TOWN, keys: () => ({}), look: () => ({ x: 24 * TILE, y: 15 * TILE, zoom: 1.1 }) }],
      over: s => {
        card(s, 'maren', { x: 0, y: 0, w: 48, h: 48 }, 90, 'maren/idle.png', while_(s, ['people']));
        card(s, 'capling', { x: 0, y: 0, w: 56, h: 56 }, 470, 'capling/idle.png', while_(s, ['monsters']));
        const herb = s.screens.get('herb');
        card(s, 'herb', { x: 0, y: 0, w: herb?.width ?? 32, h: herb?.height ?? 32 }, 850, 'herb.png', while_(s, ['plants']));
      },
      tail: 1.4,
    }),
    scene({
      screens: Object.fromEntries(keysOf(PACKS).map(p => [p, { page: 'file', path: `dist/assets/${p}-*.webp` } as const])),
      say: 'When the game is built, they are packed onto four big pictures, and every short sound into one file. So there is very little to load.',
      cuts: [{ setup: TOWN, look: () => ({ x: 24 * TILE, y: 15 * TILE, zoom: 1.1 }) }],
      over: s => {
        keysOf(PACKS).forEach((p, i) => {
          const k = ease(s.t, s.at('four') - 0.1 + i * 0.22, 0.35), x = 40 + i * 305, y = mix(-420, 70, k);
          if (k <= 0) return;
          const part = PACKS[p];
          s.paper(x, y, 285, 380, '#8fae6a');
          s.screen(p, x + 10, y + 10, 265, 306, { ...part, y: part.y + s.t * part.w * 0.02, h: part.w * 306 / 265 });
          s.c.fillStyle = COLORS.cream; s.c.fillRect(x + 4, y + 322, 277, 54);
          s.text(p, x + 142, y + 349, { size: 30, title: true, align: 'center' });
        });
        const k = while_(s, ['sound']);
        if (k > 0) {
          const y = mix(H + 10, 500, k);
          s.paper(240, y, 800, 130);
          s.text('sfx.mp3', 268, y + 66, { size: 32, title: true });
          // one long strip, a sound after another
          for (let i = 0; i < 92; i++) { const h = 8 + 52 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.31)) * (i % 7 === 6 ? 0.1 : 1); s.c.fillStyle = i % 14 < 7 ? COLORS.wood : COLORS.ink; s.c.fillRect(460 + i * 6, y + 66 - h / 2, 4, h); }
        }
      },
      tail: 1.7,
    }),
    scene({
      screens: frames('m', MODEL_TURNS, () => ({ page: 'lab', tab: 'models', entry: 'models/props/cottage.glb#0', steps: 4, view: { zoom: 2 } })),
      say: 'The ground is a real surface, with hills and rocky ledges. Buildings are real models. People are drawings standing up, always facing you.',
      cuts: [
        { setup: 'unwild; area hill; clock 9:30; tp 19.8 16.8; face n; wait 2', look: (_, t) => ({ x: (17 + t * 0.5) * TILE, y: 13.5 * TILE, zoom: 1.25 }), keys: () => ({ y: -1 }) },
        { on: 'buildings', setup: TOWN },
        { on: 'people', setup: `${TOWN}; tp 22 13.6; face n`, look: s => ({ x: s.world.mage.x, y: s.world.mage.y, h: 16, zoom: 1.9 }), keys: n => { const turn = n * Math.PI / 60; return { x: Math.cos(turn), y: Math.sin(turn) }; } },
      ],
      over: (s, i, t) => {
        // the lab turns a model round: one picture of it for every few steps
        if (i === 1) { const n = Math.min(MODEL_TURNS - 1, Math.floor(t * 15)); s.screen(`m${n}`); }
      },
      tail: 1.8,
    }),
    scene({
      say: 'Then comes the light. The sun throws shadows, lamps glow at night, and a dark ink line runs round every shape.',
      cuts: [
        { setup: 'area town; clock 7:00; tp 24 17; face n; wait 2', each: s => { s.world.time.minutes = 6.6 * 60 + s.t * 170; }, look: () => ({ x: 25 * TILE, y: 14 * TILE, zoom: 1.1 }) },
        { on: 'lamps', setup: 'day 1; area town; clock 21:30; tp 20.4 16.6; face e; wait 2', look: () => ({ x: 21.5 * TILE, y: 15 * TILE, zoom: 1.25 }), keys: () => ({ x: 0.6 }) },
        { on: 'ink', setup: 'area town; clock 10:00; tp 25.4 14.4; face s; wait 2', look: (s, t) => ({ x: s.world.mage.x, y: s.world.mage.y, h: 18, zoom: 2 + ease(t, 0.2, 1.4) * 1.6 }) },
      ],
      over: s => { strip(s, [{ on: ['sun'], text: 'sun' }, { on: ['lamps'], text: 'lamps' }, { on: ['ink'], text: 'ink' }]); },
      tail: 1.5,
    }),
    scene({
      screens: {
        ...frames('walk', WALK, () => ({ page: 'lab', tab: 'anims', entry: 'characters/mage/mage.json#walk', steps: 4 })),
        sprite: { page: 'lab', tab: 'sprites', entry: 'monsters/capling.png' },
        ...frames('fx', 6, () => ({ page: 'lab', tab: 'fx', entry: 'warn-ring-large', steps: 5 })),
        sound: { page: 'lab', tab: 'sounds', entry: 'spell-fire' },
        play: { page: 'lab', tab: 'play' },
      },
      say: 'To see it all in one place, open the asset lab in the test build. Every sprite, effect and sound is there to look at on its own.',
      cuts: [{ setup: TOWN, look: () => ({ x: 24 * TILE, y: 15 * TILE, zoom: 1.1 }) }],
      over: s => {
        const n = Math.floor(s.t * 15) % WALK;
        if (s.t > s.at('open')) lab(s, `walk${n}`, while_(s, ['open']));
        if (s.t > s.at('sprite')) lab(s, 'sprite');
        if (s.t > s.at('effect')) lab(s, `fx${Math.floor(s.t * 12) % 6}`);
        if (s.t > s.at('sound')) lab(s, 'sound');
        if (s.t > s.at('look')) lab(s, 'play');
      },
      tail: 1.6,
    }),
  ],
};
