// "The mine": how a floor is laid out, its rocks, its ways down and its folder. Tab "The mine" of the shareable doc.
import { TILE } from '../../../src/game/area';
import { near, note, press, scene, sheet, spell, spells, while_, type Cut } from '../cuts';
import type { Section } from '../section';
import { COLORS, H, mix, W, type Shot } from '../shot';

const DOWN = (floor: number, more = ''): string => `day 4; floor ${floor}; teach; mana 999; ${more ? `${more}; ` : ''}wait 4`;

/** The floor he is on as a small plan: its rooms and passages, its rocks, and him. */
function plan(s: Shot, k: number): void {
  if (k <= 0) return;
  const rows = s.hook.map().split('\n').filter(r => r.length > 20), px = 11, wide = Math.max(...rows.map(r => r.length)) * px, high = rows.length * px, x0 = W - wide - 50, y0 = 60, c = s.c;
  c.save(); c.globalAlpha = k;
  s.paper(x0 - 16, y0 - 16, wide + 32, high + 32, COLORS.night);
  rows.forEach((row, y) => { [...row].forEach((ch, x) => {
    if (ch === '^') return;
    c.fillStyle = ch === '@' ? '#8fc1ff' : ch === 'm' ? '#ff9d8a' : ch === 'r' ? '#c9b78f' : '#5d5a86';
    c.fillRect(x0 + x * px, y0 + y * px, px, px);
  }); });
  c.restore();
}

/** Chip a rock away with one earth spell after another, and count the chips. */
const chip = (on: string, at: string, casts: number): Cut => ({
  on, setup: DOWN(3, at), speed: 1.7, look: s => ({ x: s.world.mage.x + 20, y: s.world.mage.y, h: 12, zoom: 1.8 }),
  ready: s => { near(s); }, keys: press(spells(...Array.from({ length: casts }, (_, i) => [1 + i * 46, 'earth'] as const))),
});
const chips = (s: Shot): number => Math.max(0, ...Object.values(s.world.areas['mine']?.props ?? {}).map(p => p['chips'] ?? 0));

export const theMine: Section = {
  id: 'the-mine', title: 'The mine', tab: 'The mine',
  pages: ['mine.md'],
  scenes: [
    scene({
      say: 'The mine has no bottom. Every floor is laid out as you step onto it: nine rooms, picked from a small set of pieces, and joined by passages.',
      cuts: [
        { setup: DOWN(1), keys: () => ({ y: -1 }) },
        { on: 'floor', setup: DOWN(2), keys: () => ({ y: -1 }) },
        { on: 'step', setup: DOWN(3), keys: () => ({ y: -1 }) },
        { on: 'picked', setup: DOWN(4), keys: () => ({ y: -1 }) },
        { on: 'joined', setup: DOWN(7), keys: () => ({ y: -1 }) },
      ],
      over: s => { plan(s, while_(s, ['floor'])); note(s, { x: 150, y: H - 70 }, `floor ${s.world.mine.floor}`, 1, { size: 40 }); },
    }),
    scene({
      say: 'Earth magic breaks the rocks. Plain stone takes two chips, ore takes three, and crystal four.',
      cuts: [
        { setup: DOWN(3, 'tp 16.8 16.2; face e'), ready: s => { near(s); }, look: s => ({ x: s.world.mage.x + 20, y: s.world.mage.y, h: 12, zoom: 1.8 }), keys: press(spell(20, ['earth', 'earth'])) },
        chip('plain', 'tp 16.8 14.2; face e', 2), chip('ore', 'tp 15.8 7.2; face e', 3), chip('crystal', 'tp 14.2 12.2; face w', 4),
      ],
      over: (s, i) => { const of = [0, 2, 3, 4][i] ?? 0; if (of) note(s, { x: W / 2, y: H - 70 }, `${['', 'stone', 'ore', 'crystal'][i] ?? ''} ${Math.min(of, chips(s))} of ${of}`, 1, { size: 40 }); },
      tail: 2.4,
    }),
    scene({
      say: 'There are two ways down. Beat everything on the floor, or find one of the holes hiding under its rocks.',
      cuts: [
        { setup: DOWN(3, 'tp 22.6 24.6; face e'), ready: s => { near(s, ['rubble-mite', 2.6, 0]); s.world.monsters.calm = true; }, keys: press({ 2: { lock: true }, ...spell(50, ['wind', 'wind'], 'bolt'), ...spell(110, ['water', 'water'], 'bolt'), ...spell(170, ['wind', 'wind'], 'bolt') }), look: () => ({ x: 24 * TILE, y: 24.8 * TILE, zoom: 1.5 }) },
        { on: 'find', setup: DOWN(3, 'tp 16.7 5.7; face e'), ready: s => { near(s); }, keys: press({ ...spell(10, ['earth', 'earth']), ...spell(75, ['earth', 'earth']) }), look: () => ({ x: 17.4 * TILE, y: 5.6 * TILE, zoom: 1.6 }) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'Every fifth floor has a lift, so another day you can start from there.',
      cuts: [
        { setup: 'day 5; floor 5; area mountain; clock 9:00; tp 20.6 8.6; face n; wait 2', look: s => ({ x: 20.6 * TILE, y: 5.4 * TILE, h: 14, zoom: mix(1.7, 1.35, Math.min(1, s.t / 3)) }) },
        { on: 'another', keys: () => ({ y: -1 }) },
      ],
      over: (s, i) => { if (i === 1) note(s, { x: W / 2, y: H - 70 }, s.world.mage.area === 'mine' ? `floor ${s.world.mine.floor}` : 'the lift', 1, { size: 40 }); },
      tail: 1.8,
    }),
    scene({
      say: 'The mine was the first part of the game with a folder of its own. Its rooms, its rocks and its monsters are all in there, and every later part copied the idea.',
      cuts: [{ setup: DOWN(6), ready: s => { near(s, ['rubble-mite', 3.6, 0.8], ['drip-slime', -3, 1.4], ['rubble-mite', -4.2, -0.6], ['drip-slime', 3.6, 2.6]); }, keys: press({ 40: { lock: true }, ...spell(60, ['fire']), ...spell(130, ['earth', 'wind']), ...spell(230, ['water']), ...spell(320, ['fire', 'wind']), ...spell(420, ['earth', 'wind']) }) }],
      over: s => { const lit = (a: string, b: string): boolean => s.t > s.at(a) - 0.05 && s.t < s.at(b) - 0.05; sheet(s, -50, 60, 'src/features/mine/', [{ text: 'rules/floor.ts', lit: lit('rooms', 'rocks') }, { text: 'rules/tables.ts', lit: lit('rocks', 'monsters') }, { text: 'content.ts', lit: lit('monsters', 'all') }, { text: 'look.ts' }, { text: 'dev.ts' }], while_(s, ['folder'])); },
    }),
  ],
};
