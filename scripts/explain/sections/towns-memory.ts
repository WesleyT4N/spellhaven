// "The town's memory": what is remembered, how the news travels and grows, mistakes, and jobs. Tab of the same name.
import { TILE } from '../../../src/game/area';
import { villagerRow } from '../../../src/game/data/villagers';
import { happening, toldCount } from '../../../src/game/memory';
import { must } from '../../../src/must';
import { note, press, scene, settle, sheet, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

/** A morning on which Fen has found out about two imps and Wick about a felled tree, `wait` steps in. */
function morning(s: Shot, wait: number, x = 23, y = 17.4): void {
  s.hook.reset(1);
  s.hook.run('day 1; clock 8:00; area forest; wait 420');
  town(s);
  s.hook.run(`recall beat bramble-imp 2; recall felled; area town; tp 22.5 15.5; face n; clock 8:00; wait ${wait}; tp ${x} ${y}; face n; wait 2`);
}
/** A town that passes news on, and that has met its mage. */
function town(s: Shot): void {
  s.world.memory.gossips = true;
  for (const v of Object.values(s.world.villagers.byId)) v.met = true;
}
const villager = (s: Shot, id: string): { x: number; y: number } => s.world.areas['town']?.actors.find(a => a.row === id) ?? s.world.mage;
const between = (s: Shot, a: string, b: string): { x: number; y: number } => { const p = villager(s, a), q = villager(s, b); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 20 }; };
const WORDS: Readonly<Record<string, string>> = { beat: 'beat monsters', felled: 'felled a tree', 'lit-lantern': 'lit the lantern', 'watered-field': 'watered the field', 'hearth-out': 'put the hearth out' };

export const townsMemory: Section = {
  id: 'towns-memory', title: 'The town\'s memory', tab: 'The town\'s memory',
  pages: ['memory.md'],
  scenes: [
    scene({
      say: 'The town remembers what you do. Every deed worth talking about goes on a list: what it was, where, when, and who was close enough to see.',
      cuts: [
        { setup: 'day 1; teach; area town; clock 17:30; tp 19 16.8; face n; mana 999', ready: town, keys: press(spell(60, ['fire'])), look: s => ({ x: s.world.mage.x + 40, y: s.world.mage.y, h: 14, zoom: 1.4 }) },
      ],
      over: s => {
        const h = s.world.memory.happened.find(o => o.deed === 'lit-lantern');
        if (!h) return;
        const seen = Object.entries(s.world.memory.knows).filter(([, list]) => list.some(k => k.id === h.id)).map(([id]) => must(villagerRow(id), 'their row').name);
        sheet(s, 60, 60, 'the list', [
          { text: 'what', right: WORDS[h.deed] ?? h.deed, lit: while_(s, ['what', 2], ['where']) > 0.5 }, { text: 'where', right: h.area, lit: while_(s, ['where'], ['when']) > 0.5 },
          { text: 'when', right: `day ${h.day}, 5:30 PM`, lit: while_(s, ['when'], ['who']) > 0.5 }, { text: 'who saw', right: seen.join(', '), lit: while_(s, ['who']) > 0.5 },
        ], while_(s, ['list']), 420);
      },
    }),
    scene({
      say: 'Then the news travels. A villager who knows leaves work, walks over to one who doesn\'t, and tells them.',
      cuts: [{ ready: s => { morning(s, 0, 22.3, 14.9); }, hud: 1, look: s => ({ ...between(s, 'wick', 'maren'), zoom: 1.45 }) }],
      tail: 2.6,
    }),
    scene({
      say: 'Each time it is told, the story grows. Two imps become six, and six become ten.',
      cuts: [
        { ready: s => { morning(s, 700, 34.2, 12); }, hud: 1, look: s => ({ ...between(s, 'fen', 'isolde'), zoom: 1.6 }) },
        { on: 'six', nth: 2, ready: s => { morning(s, 4070, 9.6, 23.4); }, hud: 1, look: s => ({ ...between(s, 'wick', 'tobin'), zoom: 1.6 }) },
      ],
      over: s => {
        const n = happening(s.world, 1)?.count ?? 2;
        ([['two'], ['six'], ['ten']] as const).forEach((on, hops) => { note(s, { x: W / 2 + (hops - 1) * 210, y: H - 84 }, `${toldCount(n, hops)} imps`, while_(s, on), { size: 44 }); });
      },
      tail: 1.8,
    }),
    scene({
      say: 'They remember your mistakes as well, but only to tease you. What your magic spoils is put right by morning.',
      cuts: [
        { setup: 'day 4; teach; area town; clock 9:00; tp 18.2 13.4; face n; mana 999', ready: town, keys: press(spell(40, ['water'])), look: () => ({ x: 19.4 * TILE, y: 12.6 * TILE, zoom: 1.6 }) },
        { on: 'tease', ready: s => { s.hook.run('tp 21.3 13.7; face n; wait 2'); }, hud: 1, keys: press({ 1: { interact: true } }) },
        { on: 'morning', ready: s => { settle(s, false); s.hook.run('day 1; clock 6:10; wait 30'); }, look: () => ({ x: 19.4 * TILE, y: 12.6 * TILE, zoom: 1.6 }) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'And sometimes a story turns into a job. Somebody hears what you can do, and asks you to do it for them.',
      cuts: [{ ready: s => { morning(s, 3600, 34.7, 11.4); }, hud: 1, keys: press({ 90: { interact: true } }) }],
      tail: 2,
    }),
  ],
};
