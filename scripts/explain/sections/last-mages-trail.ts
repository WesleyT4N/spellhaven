// "The last mage's trail": her old spells, how each is answered, and her scenes. Tab of the same name of the shareable doc.
import { ECHOES } from '../../../src/features/trail/rules/tables';
import { TILE } from '../../../src/game/area';
import { alone, note, over, press, scene, sheet, spell, while_, type Cut } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

/** Beside one of her spells, with every shape known. */
const by = (area: string, x: number, y: number, face: string, clock = '9:00'): string => `day 4; teach; floor 5; area ${area}; clock ${clock}; tp ${x} ${y}; face ${face}; mana 999; wait 2`;
const SEAL = 'day 4; teach; floor 5; mana 999; face e; wait 2';
/** Close enough to the seal for his ring to reach it. */
const beside = (s: Shot): void => { alone(s); s.world.mage.x += 40; s.world.mage.y -= 22; };
const middle = (s: Shot): { x: number; y: number } => {
  const row = ECHOES.find(e => e.area === s.world.mage.area), m = s.world.mage;
  return row && row.floor === undefined ? { x: (row.tx * TILE + m.x) / 2, y: (row.ty * TILE + m.y) / 2 } : { x: m.x + 24, y: m.y - 24 };
};
const close = (zoom: number) => (s: Shot): { x: number; y: number; h: number; zoom: number } => ({ ...middle(s), h: 14, zoom });
const at = (on: string | undefined, setup: string, zoom: number, nth = 1): Cut => ({ ...(on === undefined ? {} : { on, nth }), setup, ready: alone, look: close(zoom) });

export const lastMagesTrail: Section = {
  id: 'last-mages-trail', title: 'The last mage\'s trail', tab: 'The last mage\'s trail',
  pages: ['trail.md'],
  scenes: [
    scene({
      say: 'Someone had the tower before you, and some of her spells are still running, out in the wilds.',
      cuts: [at(undefined, 'day 4; teach; floor 3; unwild; area hill; clock 9:00; tp 16.2 15.2; face w; wait 2', 1.1), at('spells', by('forest', 17, 4.6, 'n'), 1.45), at('wilds', by('beach', 16.5, 21, 'n', '7:30'), 1.3)],
      tail: 1.6,
    }),
    scene({
      say: 'To undo one, cast the same spell back at it: the same runes, in the same shape. This ball of fire wants a bolt of fire.',
      cuts: [
        { setup: by('hill', 16.4, 15.1, 'w', '10:00'), ready: alone, look: close(1.7), keys: press(spell(60, ['water'])) },
        { on: 'ball', setup: by('hill', 16.4, 15.1, 'w', '10:00'), ready: alone, look: close(1.7), keys: press(spell(70, ['fire'])) },
      ],
      over: (s, i) => {
        note(s, { x: W / 2 - 170, y: H - 70 }, 'same runes', while_(s, ['same', 2]) * (i === 0 ? 1 : 0), { size: 38 });
        note(s, { x: W / 2 + 170, y: H - 70 }, 'same shape', while_(s, ['same', 3]) * (i === 0 ? 1 : 0), { size: 38 });
        if (i === 1) note(s, { x: W / 2, y: H - 70 }, 'fire + bolt', while_(s, ['bolt']), { size: 38 });
      },
      tail: 1.9,
    }),
    scene({
      say: 'There is one for each element, and one for each shape. Fire on the hill. Wind in the forest. A wall of earth on the beach.',
      cuts: [
        at(undefined, by('hill', 16.4, 15.1, 'w', '10:00'), 1.35),
        { ...at('fire', by('hill', 16.4, 15.1, 'w', '10:00'), 1.6), keys: press(spell(6, ['fire'])) },
        { ...at('wind', by('forest', 17, 3, 'e'), 1.5), keys: press(spell(18, ['wind'], 'spray')) },
        { ...at('wall', by('beach', 16.5, 21, 'n', '7:30'), 1.4), keys: press(spell(26, ['earth'], 'wall')) },
      ],
      over: s => { sheet(s, -50, 60, 'her spells', ECHOES.slice(0, 4).map((e, i) => ({ text: `${e.runes[0] ?? ''} ${e.shape}`, right: ['hill', 'forest', 'beach', 'mine'][i] ?? '', lit: i < 3 && while_(s, [['fire', 'wind', 'wall'][i] ?? ''], i < 2 ? [['wind', 'wall'][i] ?? ''] : 99) > 0.5 })), while_(s, ['element']), 340); },
      tail: 1.8,
    }),
    scene({
      say: 'The next one is deep in the mine, and it isn\'t a lesson. It is a seal, and it is fading. Cast a ring of water, and it holds again.',
      cuts: [
        { setup: SEAL, ready: beside, look: s => ({ x: s.world.mage.x + 12, y: s.world.mage.y - 14, h: 0, zoom: 1.5 }) },
        { on: 'fading', look: s => ({ x: s.world.mage.x + 12, y: s.world.mage.y - 18, h: 0, zoom: 2 }), keys: press(spell(110, ['water'], 'ring')) },
      ],
      over: s => { over(s, { x: s.world.mage.x + 24, y: s.world.mage.y - 42, h: 10 }, 'the seal', [{ text: 'mine, floor 5' }], while_(s, ['seal'], ['cast']), 130, 60); },
      tail: 2.2,
    }),
    scene({
      say: 'Each time she appears for a moment, and tells you a little more of what happened here.',
      cuts: [
        { setup: by('hill', 16.4, 15.1, 'w', '10:00'), ready: s => { alone(s); s.hook.run('rune 1; cast; wait 90'); }, shown: true },
      ],
      tail: 2.4,
    }),
  ],
};
