// "Story and first week": beats, the week's plan and the cutscenes. Tab "Story and first week" of the shareable doc.
import { fresh, knows, note, press, raidDay, scene, settle, spell, weekPage, while_ } from '../cuts';
import type { Section } from '../section';
import { COLORS, H, W, type Shot } from '../shot';

/** The first seven days along the bottom, the ones spoken of lit. */
function week(s: Shot, lit: ReadonlyArray<readonly [day: number, on: readonly [string, number?], what: string]>): void {
  const w = 156, x0 = (W - w * 7) / 2, y = H - 128;
  for (let d = 1; d <= 7; d++) {
    const row = lit.find(l => l[0] === d), k = row ? while_(s, row[1]) : 0;
    s.paper(x0 + (d - 1) * w + 6, y - k * 12, w - 12, 96, k > 0.4 ? COLORS.gold : COLORS.cream);
    s.text(`day ${d}`, x0 + (d - 0.5) * w, y + 28 - k * 12, { size: 28, title: true, align: 'center' });
    if (row && k > 0.4) s.text(row[2], x0 + (d - 0.5) * w, y + 64 - k * 12, { size: 25, align: 'center' });
  }
}

/** A new game past its arrival, at one of the casting lessons. */
function first(s: Shot, script: string): void {
  fresh(s, '');
  s.world.story.walkIn = 0; s.world.story.lead = null; s.world.story.named = true;
  s.hook.run(`calm; area town; mana 100; ${script}; wait 2`);
  settle(s, true);
}

export const storyWeek: Section = {
  id: 'story-week', title: 'Story and first week', tab: 'Story and first week',
  pages: ['story.md', 'lessons.md'],
  scenes: [
    scene({
      say: 'A new game starts at nine in the morning. The mage walks up the road, and someone is waiting there.',
      cuts: [
        { ready: s => { s.hook.newGame(1); }, shown: true },
        { on: 'walks', ready: s => { fresh(s, ''); s.world.mage.x += 38; }, look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 50, zoom: 1.25 }) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'The story is a string of beats, one at a time. Each shows you one line to follow, and one marker to walk to.',
      cuts: [{ ready: s => { fresh(s, 'wait 45'); s.world.mage.x += 38; }, hud: 1, keys: n => (n > 200 && n < 250 ? { y: -1 } : {}), look: s => ({ x: s.world.mage.x + 400, y: s.world.mage.y - 400, zoom: 1.25 }) }],
      over: s => { note(s, { x: 210, y: H - 70 }, `beat: ${s.world.story.beat}`, while_(s, ['beats']), { size: 34 }); },
      tail: 1.8,
    }),
    scene({
      say: 'A beat ends when the thing it asks for happens. None of them locks anything. Walk past them all if you like, and the next morning moves the story on.',
      cuts: [
        { ready: s => { fresh(s, 'job wick-lantern; clock 17:40; tp 19 16.8; face n; mana 99'); s.world.story.beat = 'lantern'; s.world.story.walkIn = 0; s.world.story.lead = null; }, hud: 1, keys: press(spell(70, ['fire'])), look: s => ({ x: s.world.mage.x + 400, y: s.world.mage.y - 400, zoom: 1.25 }) },
        { on: 'walk', ready: s => { fresh(s, 'area forest; clock 13:00; tp 14 12; face e'); s.world.story.walkIn = 0; }, hud: 1, keys: () => ({ x: 1 }) },
        { on: 'morning', setup: 'day 1; area town; clock 6:20; tp 24 19; face n; wait 2', keys: () => ({ y: -1 }) },
      ],
      over: (s, i) => { if (i === 0) note(s, { x: 230, y: H - 70 }, `beat: ${s.world.story.beat || 'done'}`, 1, { size: 34 }); },
    }),
    scene({
      say: "Four villagers each ask for one small spell that day. So by the time you see your tower, you have used every element. The next morning, Old Fen's targets show you what a shape is for.",
      cuts: [
        { ready: s => { first(s, 'lesson lantern; clock 10:00; tp 19 17.4; face n'); }, hud: 1, keys: press(spell(50, ['fire'])) },
        { on: 'small', ready: s => { first(s, 'lesson field; clock 10:40; tp 5 22.3; face e'); }, hud: 1, keys: press(spell(40, ['water'])) },
        { on: 'time', ready: s => { first(s, 'lesson boulder; clock 11:20; tp 37.6 13.8; face n'); }, hud: 1, keys: press({ ...spell(20, ['earth']), 70: { cast: true } }) },
        { on: 'used', ready: s => { first(s, 'lesson washing; clock 12:00; tp 17 11; face n'); }, hud: 1, keys: press(spell(30, ['wind'])) },
        { on: 'next', ready: s => { first(s, 'day 1; wait 1; area town; lesson practice; clock 9:00; tp 27.6 18.2; face e'); }, hud: 1, keys: press(spell(50, ['fire'], 'bolt')) },
        { on: 'shape', ready: s => { first(s, 'day 1; wait 1; area town; lesson practice; clock 9:00; tp 26.9 22.7; face n'); }, hud: 1, keys: press(spell(30, ['fire'], 'spray')) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'The first week has a plan. The job board on day two. The forest on day three. Monsters on day four, and again on day seven.',
      cuts: [
        { setup: 'day 1; area town; clock 9:00; tp 24 19; face n; wait 2', keys: n => (n < 60 ? { y: -1 } : {}) },
        { on: 'board', setup: 'day 1; area town; clock 9:00; tp 26.5 13.6; face n; wait 2', keys: n => (n < 14 ? { y: -1 } : {}) },
        { on: 'forest', setup: 'day 2; area forest; clock 11:00; tp 20 11.8; face e; wait 2', keys: () => ({ x: 1 }) },
        { on: 'monsters', ready: s => { raidDay(s, 'clock 20:59; tp 25.4 14; face w; wait 200; wave 3; wait 400'); } },
        { on: 'again', ready: s => { raidDay(s, 'clock 20:59; wait 90; wave 5; tp 14 13.6; face w; wait 800'); }, keys: press(spell(4, ['water', 'water'], 'bolt')) },
      ],
      over: s => { week(s, [[2, ['board'], 'job board'], [3, ['forest'], 'forest'], [4, ['monsters'], 'monsters'], [7, ['again'], 'monsters']]); },
      tail: 1.8,
    }),
    scene({
      say: 'The big moments are cutscenes, and at the end of the week, one page adds up what you did.',
      cuts: [
        { ready: s => { s.hook.reset(1); s.hook.run('day 6; area town; clock 9:00; wait 60'); }, shown: true },
        { on: 'page', ready: s => { raidDay(s, 'clock 20:59; tp 24 18; face n; wait 90; wave 5; wait 600'); knows(s); s.world.story.tally = { monsters: 31, gold: 480 }; weekPage(s); }, shown: true },
      ],
      tail: 2,
    }),
  ],
};
