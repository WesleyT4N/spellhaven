// "Raising the tower": the ruin, what a floor takes, the four stones, the three floors, and the light and shield. Tab of the same name.
import { FLOOR_ROWS } from '../../../src/features/raising/rules/tables';
import { TILE } from '../../../src/game/area';
import { itemRow } from '../../../src/game/data/items';
import { UPGRADES } from '../../../src/game/data/upgrades';
import { must } from '../../../src/must';
import { alone, near, note, press, raidDay, scene, sheet, spell, strip, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W } from '../shot';

const HILL = 'area hill; clock 10:00; mana 999', GOODS = 'give stone 60; give ore 15; give boss-heart 1; helped 6';
const FINISHED = `floors 3; unwild; teach; ${UPGRADES.map(u => `upgrade ${u.id}; wait 2`).join('; ')}`;
const tower = (zoom: number, y = 10) => (): { x: number; y: number; zoom: number } => ({ x: 16 * TILE, y: y * TILE, zoom });

export const raisingTower: Section = {
  id: 'raising-tower', title: 'Raising the tower', tab: 'Raising the tower',
  pages: ['raising-the-tower.md'],
  scenes: [
    scene({
      say: 'The tower starts as a ruin, with a hole in the wall and weeds on the floor. It takes three floors to finish it.',
      cuts: [
        { setup: `day 4; grow; floors 0; ${HILL}; tp 16 13.4; face n; wait 2`, ready: alone, look: tower(1.25, 11) },
        { on: 'hole', setup: 'day 4; grow; floors 0; area tower; clock 10:00; wait 2', keys: () => ({}) },
        { on: 'takes', setup: `day 4; ${FINISHED}; ${HILL}; tp 16 13.4; face n; wait 2`, ready: alone, look: tower(1.1, 10) },
      ],
      tail: 1.6,
    }),
    scene({
      say: 'Each floor is earned by a bit of everything: stone from the mine, the heart of a raid boss, and jobs done for the town.',
      cuts: [
        { setup: `day 4; floors 1; unwild; ${GOODS}; ${HILL}; tp 12.25 12.6; face n; wait 2`, ready: alone, hud: 1, keys: press({ 40: { interact: true } }) },
        { on: 'stone', setup: 'day 4; floor 3; teach; mana 999; tp 16.8 14.2; face e; wait 4', ready: s => { near(s); }, look: s => ({ x: s.world.mage.x + 20, y: s.world.mage.y, h: 12, zoom: 1.7 }), keys: press({ ...spell(1, ['earth', 'earth']), ...spell(70, ['earth', 'earth']) }) },
        { on: 'heart', ready: s => { raidDay(s, 'clock 20:59; wait 90; wave 5; tp 14 13.6; face w; wait 800'); }, keys: press(spell(6, ['water', 'water'], 'bolt')) },
        { on: 'jobs', setup: 'day 4; area town; clock 9:00; tp 26.5 13.2; face n; wait 2', keys: n => (n < 10 ? { y: -1 } : {}) },
      ],
      over: s => {
        const row = FLOOR_ROWS[1];
        if (row) sheet(s, 50, 60, 'the workshop', [...row.items.map((it, i) => ({ text: must(itemRow(it.item), 'its row').name, right: String(it.count), lit: i === 0 ? while_(s, ['stone'], ['heart']) > 0.5 : i === 2 && while_(s, ['heart'], ['jobs']) > 0.5 })), { text: 'Jobs done', right: String(row.jobs), lit: while_(s, ['jobs']) > 0.5 }], while_(s, ['stone']), 330);
      },
      tail: 1.7,
    }),
    scene({
      say: 'Then you raise it with spells. Four stones stand round the tower, and each asks for an element. Light all four together, and a layer goes up.',
      cuts: [
        { setup: `day 4; grow; floors 0; unwild; teach; ${HILL}; tp 11.25 14.8; face n; wait 2`, ready: alone, look: tower(1.05, 10.6) },
        { on: 'asks', setup: `day 4; grow; floors 0; unwild; teach; ${HILL}; tp 11.25 14.8; face n; wait 2`, ready: alone, look: s => ({ x: s.world.mage.x + 30, y: s.world.mage.y - 40, zoom: 1.6 }), keys: press(spell(20, ['earth'])) },
        { on: 'light', ready: s => { s.hook.run('tp 11.5 10.6; face n; rune 2; cast; wait 60; tp 20.5 10.1; face n; rune 4; cast; wait 60; tp 17.9 12.9; face e; wait 2'); }, look: tower(1.0, 10.6), keys: press(spell(26, ['fire'])) },
      ],
      over: s => { note(s, { x: W / 2, y: H - 70 }, 'a layer goes up', while_(s, ['goes']), { size: 38 }); },
      tail: 2.8,
    }),
    scene({
      say: 'First comes the home. Then the workshop, where the brewing bench moves in. And at the top, a room for the stormglass.',
      cuts: [
        { setup: 'day 5; floors 1; unwild; upgrade pot; wait 2; upgrade crystal; wait 2; upgrade rack; wait 2; area tower; clock 17:00; wait 2' },
        { on: 'workshop', setup: 'day 5; floors 2; unwild; area tower-workshop; tp 4.6 4.6; face n; repair bench; upgrade still; wait 2; clock 10:00; tp 4.6 5.2; wait 2' },
        { on: 'top', setup: `day 5; ${FINISHED}; area tower-top; clock 17:00; tp 4.7 5.8; face n; wait 2` },
      ],
      over: s => { strip(s, [{ on: ['home'], text: 'home' }, { on: ['workshop'], text: 'workshop' }, { on: ['top'], text: 'top floor' }]); },
      tail: 1.7,
    }),
    scene({
      say: 'When it is all done, the spire lights up. From then on, each stone you charge before a raid is a quarter of a shield over the inn.',
      cuts: [
        { setup: `day 5; ${FINISHED}; weather clear; light 4; ${HILL}; clock 19:30; tp 16 13.6; face s; wait 2`, ready: alone, look: tower(1.05, 9) },
        { on: 'charge', setup: `day 5; ${FINISHED}; weather clear; light 0; ${HILL}; clock 17:00; tp 11.25 14.8; face n; wait 2`, ready: alone, look: s => ({ x: s.world.mage.x + 30, y: s.world.mage.y - 40, zoom: 1.5 }), keys: press(spell(2, ['earth'])) },
        { on: 'quarter', ready: s => { raidDay(s, `${FINISHED}; light 4; area town; clock 20:59; wait 90; wave 3; tp 21.4 14.7; face n; wait 500`); }, look: s => ({ x: s.world.mage.x + 30, y: s.world.mage.y - 90, zoom: 1.15 }) },
      ],
      over: (s, i) => { if (i === 1) note(s, { x: W / 2, y: H - 70 }, `${s.world.floors.charge.filter(Boolean).length} of 4 stones`, 1, { size: 38 }); },
      tail: 2,
    }),
  ],
};
