// "Mage and spells": his moves, and how a spell is put together and lands. Tab "Mage and spells" of the shareable doc.
import { spellFor, type ShapeId } from '../../../src/game/data/spells';
import { RESIST_DAMAGE, WEAK_DAMAGE } from '../../../src/game/data/monsters';
import { TWIN_RUNES } from '../../../src/game/data/skills';
import { TILE } from '../../../src/game/area';
import { alone, near, note, over, press, scene, spell, strip, type Rune } from '../cuts';
import type { Section } from '../section';
import { FPS, H, W, type Shot } from '../shot';

const GLADE = 'day 2; area forest; teach; regrow; clock 11:00; calm; tp 31 11.6; face e; mana 999; wait 2';
const HILL = 'day 2; unwild; area hill; teach; clock 11:00; calm; tp 23 13; face e; mana 999; wait 2';
const target = (s: Shot): { x: number; y: number; hp: number; maxHp: number } | undefined => s.world.areas[s.world.mage.area]?.actors.find(a => a.id.startsWith('dev:'));
const shapes = (at: number, shape: ShapeId) => spell(at, ['fire'], shape);
/** Is this the frame a word begins on? */
const said = (s: Shot, word: string): boolean => Math.round(s.at(word) * FPS) === s.frame;
/** The mage throws `runes` at once, in the runes' own shape, and its name comes up. */
const pair = (on: string, nth: number, runes: readonly Rune[]) => ({ on, nth, setup: HILL, ready: (s: Shot) => { near(s, ['bark-ram', 2.2, 0], ['capling', 1, 1.3], ['bramble-imp', -1.2, -0.9]); }, keys: press(spell(1, runes)) });
const PAIRS: ReadonlyArray<readonly [Rune, Rune]> = [['fire', 'water'], ['fire', 'earth'], ['earth', 'wind']];

export const mageSpells: Section = {
  id: 'mage-spells', title: 'Mage and spells', tab: 'Mage and spells',
  pages: ['mage.md', 'runes.md', 'spells.md', 'states.md', 'skills.md'],
  scenes: [
    scene({
      say: 'The mage walks, dodges and casts. A dodge lasts a quarter of a second, and for most of it nothing can touch him.',
      cuts: [
        { setup: 'day 2; area forest; teach; clock 11:00; tp 24.6 11.8; face e; mana 99; wait 2', ready: alone, keys: press({ 88: { x: 1, dodge: true }, 130: { lock: true }, ...spell(136, ['wind']) }, n => (n < 88 ? { x: 1 } : {})) },
        { on: 'dodge', setup: 'day 2; area forest; teach; clock 11:00; tp 27 11.8; face e; mana 99; wait 2', ready: s => { near(s, ['bark-ram', 2.2, 0]); }, speed: (_, t) => (t > 0.9 && t < 3.4 ? 0.35 : 1), keys: press({ 58: { x: -1, y: -0.4, dodge: true } }, n => (n > 58 && n < 100 ? { x: -1 } : {})) },
      ],
    }),
    scene({
      say: 'A spell is two choices. The runes say what it is made of. The shape says how it flies: a bolt, a spray, a ring or a wall.',
      cuts: [
        {
          // the row of runes and shapes at the foot of the screen, as he picks one of each
          setup: GLADE, ready: s => { near(s, ['bramble-imp', 3.4, 0]); }, hud: 1,
          each: s => { if (said(s, 'runes')) s.hook.step(1, { rune: 0 }); if (said(s, 'shape')) s.hook.step(1, { shape: 'ring' }); },
          look: s => ({ x: s.world.mage.x, y: s.world.mage.y + 400, zoom: 1.4 }),
        },
        { on: 'bolt', setup: GLADE, ready: s => { near(s, ['bark-ram', 3, 0]); }, keys: press(shapes(1, 'bolt')) },
        { on: 'spray', setup: GLADE, ready: s => { near(s, ['bark-ram', 2, 0]); }, keys: press(shapes(1, 'spray')) },
        { on: 'ring', setup: GLADE, ready: s => { near(s, ['bark-ram', 1.6, 0]); }, keys: press(shapes(1, 'ring')) },
        { on: 'wall', setup: GLADE, ready: s => { near(s, ['bark-ram', 2.6, 0]); }, keys: press(shapes(1, 'wall')) },
      ],
      over: (s, i) => { if (i > 0) strip(s, [{ on: ['bolt'], text: 'bolt' }, { on: ['spray'], text: 'spray' }, { on: ['ring'], text: 'ring' }, { on: ['wall'], text: 'wall' }]); },
    }),
    scene({
      say: 'Put two runes together and you get something new. Fire and water make steam. Fire and earth make magma. Earth and wind make a sandstorm.',
      cuts: [
        { setup: HILL, ready: s => { near(s, ['bark-ram', 3, 0]); }, hud: 1, keys: press({ 60: { rune: 0 }, 110: { rune: 1 } }), look: s => ({ x: s.world.mage.x, y: s.world.mage.y + 400, zoom: 1.4 }) },
        pair('fire', 1, ['fire', 'water']), pair('fire', 2, ['fire', 'earth']), pair('earth', 2, ['earth', 'wind']),
      ],
      over: (s, i, t) => {
        const runes = PAIRS[i - 1];
        if (runes) note(s, { x: W / 2, y: H - 64 }, `${runes[0]} + ${runes[1]} = ${spellFor(runes)?.name ?? ''}`, Math.min(1, t / 0.3), { size: 38 });
      },
    }),
    scene({
      say: 'Every hit goes through the same small piece of code, and the element matters. What a monster fears hurts twice as much. What it resists, only half.',
      cuts: [
        { setup: GLADE, ready: s => { near(s, ['bramble-imp', 3.4, 0], ['capling', 3.6, 1.2]); }, keys: press({ ...spell(10, ['fire']), ...spell(100, ['water'], 'bolt'), ...spell(190, ['earth'], 'bolt') }) },
        { on: 'monster', setup: GLADE, ready: s => { near(s, ['bark-ram', 3.2, 0]); }, keys: press(spell(20, ['fire'])) },
        { on: 'resists', setup: GLADE, ready: s => { near(s, ['lantern-shade', 3.2, 0]); }, keys: press(spell(1, ['fire'])) },
      ],
      over: (s, i) => {
        const f = target(s);
        if (!f || i === 0) return;
        over(s, { x: f.x, y: f.y, h: 44 }, i === 1 ? 'Bark Ram' : 'Lantern Shade', [{ text: `hp ${f.hp} of ${f.maxHp}` }, { text: `fire x ${i === 1 ? WEAK_DAMAGE : RESIST_DAMAGE}`, lit: true }], 1, 130);
      },
    }),
    scene({
      say: 'Elements leave a mark, too. Soak a monster, then hit it with fire, and it bursts into steam.',
      cuts: [{ setup: HILL, ready: s => { near(s, ['bark-ram', 2, 0]); }, keys: press({ ...spell(80, ['water']), ...spell(190, ['fire']) }), look: s => ({ x: s.world.mage.x + TILE, y: s.world.mage.y, h: 16, zoom: 1.5 }) }],
      over: s => {
        strip(s, [{ on: ['soak'], text: 'wet' }, { on: ['fire'], text: 'fire' }, { on: ['steam'], text: 'steam' }]);
      },
    }),
    scene({
      say: 'Each win gives experience, and each new level a point to spend on the skill tree.',
      tail: 1.6,
      cuts: [
        { setup: 'day 2; area forest; teach; clock 11:00; calm; xp 700; tp 31 11.6; face e; mana 999; wait 2', ready: s => { near(s, ['dusk-moth', 2.6, 0]); }, keys: press({ ...spell(4, ['fire', 'fire']) }) },
        {
          // the skill tree partly walked, and one more skill learned as he says so
          on: 'level', setup: 'day 4; area town; xp 330; wait 2; learn sturdy; learn thick-cloak; learn quick-casting; learn deep-well; clock 9:00; wait 2', hud: 1,
          // (the film's world has Twin runes given free; a player this far on has not got down to it yet)
          ready: s => { s.world.progress.skills = s.world.progress.skills.filter(id => id !== TWIN_RUNES); s.hook.grimoire(); s.hook.ui({ down: true }); },
          each: s => { if (said(s, 'spend')) s.hook.ui({ confirm: true }); },
        },
      ],
    }),
  ],
};
