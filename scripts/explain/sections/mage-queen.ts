// "The mage queen": who she is, the four stones, the opposites, when she is open, the stages, and losing and winning. Tab of the same name.
import { herself } from '../../../src/features/queen/rules/duel';
import { GUARD, STAGES, STONES, type Element } from '../../../src/features/queen/rules/tables';
import { TILE } from '../../../src/game/area';
import { STEP_HZ } from '../../../src/game/clock';
import { UPGRADES } from '../../../src/game/data/upgrades';
import type { World } from '../../../src/game/world';
import { alone, note, press, scene, spell, strip, while_ } from '../cuts';
import { Fight } from '../duel';
import type { Section } from '../section';
import { COLORS, H, W, type Shot } from '../shot';

const FINISHED = `floors 3; unwild; teach; ${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}`;
const HALL = 'day 5; teach; area hall; mana 999';
const fight = new Fight();
/** She has been warning of a spell of this element for a moment. */
const warns = (element?: Element, after = 24) => (w: World): boolean => w.duel.act === 'warn' && w.duel.actT === after && (element === undefined || w.duel.element === element);
/** Both of them in the picture. */
function both(s: Shot, zoom = 1.25): { x: number; y: number; h: number; zoom: number } {
  const m = s.world.mage, her = herself(s.world) ?? s.world.duel.to;
  return { x: (m.x + her.x) / 2, y: (m.y + her.y) / 2 - 10, h: 30, zoom };
}
const onHer = (zoom: number) => (s: Shot): { x: number; y: number; h: number; zoom: number } => { const her = herself(s.world) ?? s.world.duel.to; return { x: her.x, y: her.y, h: 52, zoom }; };

export const mageQueen: Section = {
  id: 'mage-queen', title: 'The mage queen', tab: 'The mage queen',
  pages: ['the-duel.md'],
  scenes: [
    scene({
      say: 'The last boss is a queen from long ago. She built the tower, and she wants it back.',
      cuts: [
        { setup: `${HALL}; tp 11 9.3; face n`, look: (_, t) => ({ x: 11 * TILE, y: 6.4 * TILE, h: 30, zoom: 1.05 + t * 0.09 }) },
        { on: 'tower', setup: `day 5; ${FINISHED}; weather clear; light 4; area hill; clock 19:30; tp 16 13.6; face n; wait 2`, ready: alone, look: () => ({ x: 16 * TILE, y: 9 * TILE, zoom: 1.05 }) },
        { on: 'wants', ready: s => {
          s.hook.reset(1); s.hook.run(`${HALL}; tp 11 9.7; face n`);
          for (let n = 0; n < 400 && s.hook.overlays() === 0; n++) s.hook.step(1, n < 30 ? { y: -1 } : {});
          for (let n = 0; n < 6; n++) s.hook.ui({ confirm: true }); // on to the page where she asks for it
        }, hud: 1 },
      ],
      tail: 2,
    }),
    scene({
      say: 'Four magic stones circle her, one for each element. When a stone lights up, that is the spell coming next.',
      cuts: [
        { ready: s => { fight.open(s, 2, w => w.duel.act === 'glide' && w.duel.actT === 1); }, look: onHer(1.9), speed: 0.35, keys: fight.keys },
        { on: 'lights', ready: s => { fight.open(s, 2, warns('earth', 2)); }, look: s => both(s, 1.2), keys: fight.keys },
      ],
      over: (s, i) => { if (i === 0) strip(s, STONES.map((e, n) => ({ on: s.at('element') + n * 0.22 - 0.5, text: e }))); else { const e = s.world.duel.element; if (e && s.world.duel.act !== 'glide') note(s, { x: W / 2, y: H - 66 }, `${e} comes next`, while_(s, ['that']), { size: 38 }); } },
      tail: 1.8,
    }),
    scene({
      say: 'Answer it with the opposite, and her spell breaks. Water against fire. Earth against wind. And the other way round.',
      cuts: [
        { ready: s => { fight.open(s, 2, warns('fire', 6)); }, look: s => both(s), keys: fight.keys },
        { on: 'earth', ready: s => { fight.open(s, 2, warns('wind', 30)); }, look: s => both(s), keys: fight.keys },
        { on: 'other', ready: s => { fight.open(s, 2, warns('water', 36)); }, look: s => both(s), keys: fight.keys },
      ],
      over: s => { strip(s, [{ on: ['water'], text: 'water stops fire' }, { on: ['earth'], text: 'earth stops wind' }, { on: ['other'], text: 'fire stops water' }, { on: s.at('other') + 0.6, text: 'wind stops earth' }]); },
      tail: 1.9,
    }),
    scene({
      say: 'Break one, and she sinks down with no guard. That is the time to hit her. Until then, every hit does half.',
      cuts: [
        { ready: s => { fight.open(s, 2, w => w.duel.act === 'open' && w.duel.actT === 1); }, look: s => both(s, 1.35), keys: fight.keys },
        { on: 'until', ready: s => { fight.open(s, 2, w => w.duel.act === 'glide' && w.duel.actT === 1); }, look: s => both(s, 1.3), keys: press(spell(4, ['fire', 'fire'], 'bolt')) },
      ],
      over: (s, i) => { if (i === 0) note(s, { x: W / 2, y: H - 66 }, 'open: a hit does all its damage', while_(s, ['time']), { size: 36, fill: COLORS.gold }); else note(s, { x: W / 2, y: H - 66 }, `on guard: x ${GUARD}`, 1, { size: 36 }); },
      tail: 1.8,
    }),
    scene({
      say: 'She has four stages, and each is harder: more stones, longer rows, and less time to answer.',
      cuts: [
        { ready: s => { fight.open(s, 3, w => w.duel.act === 'wake' && w.duel.actT === 20); }, look: onHer(1.4), keys: fight.keys },
        { on: 'more', ready: s => { fight.open(s, 4, w => w.duel.act === 'warn' && w.duel.actT === 4); }, look: s => both(s, 1.15), keys: fight.keys },
      ],
      over: s => {
        const k = while_(s, ['four']), x = 46, y = 210, cols = [182, 292, 402];
        if (k <= 0) return;
        s.c.save(); s.c.globalAlpha = k;
        s.paper(x, y, 470, 56 + 4 * 46 + 12);
        const lit = (i: number): number => while_(s, [(['stones', 'rows', 'time'] as const)[i] ?? 'time']);
        ['stones', 'in a row', 'seconds'].forEach((name, i) => { if (lit(i) > 0.4) { s.c.fillStyle = COLORS.gold; s.c.fillRect(x + (cols[i] ?? 0) - 56, y + 10, 112, 4 * 46 + 48); } s.text(name, x + (cols[i] ?? 0), y + 30, { size: 25, align: 'center', color: COLORS.wood }); });
        STAGES.forEach((g, n) => { [`stage ${n + 1}`, String(g.stones.length), String(g.chain), (g.warn / STEP_HZ).toFixed(1)].forEach((t, i) => { s.text(t, i === 0 ? x + 18 : x + (cols[i - 1] ?? 0), y + 76 + n * 46, i === 0 ? { size: 27 } : { size: 27, align: 'center' }); }); });
        s.c.restore();
      },
      tail: 2.2,
    }),
    scene({
      say: 'Lose, and you wake at the door of her hall, and she starts again from the beginning. Win, and she is gone for good.',
      cuts: [
        { ready: s => { fight.open(s, 1, w => w.duel.act === 'warn' && w.duel.actT === 128, { react: 999, answers: false, dodges: false }); s.world.mage.hp = 1; }, look: s => both(s, 1.15) },
        { on: 'wake', ready: s => { for (let n = 0; n < 900 && !(s.world.duel.phase === 'waits'); n++) s.hook.step(1); }, look: () => ({ x: 11 * TILE, y: 9.6 * TILE, zoom: 1.05 }) },
        { on: 'win', ready: s => {
          fight.open(s, 4, w => w.duel.act === 'open' && w.duel.actT === 30);
          const her = herself(s.world); if (her) her.hp = 1;
          fight.follow(s);
          for (let n = 0; n < 600 && s.world.duel.phase !== 'over'; n++) s.hook.step(1, fight.keys(0));
        }, look: s => both(s, 1.3) },
      ],
      tail: 3,
    }),
  ],
};
