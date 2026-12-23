// "Supper in the square": the attacks stop, the evening from five to nine, the lanterns, the last scene and the later ones.
// Tab of the same name.
import { TILE } from '../../../src/game/area';
import { clockText } from '../../../src/game/calendar';
import { EVERY, LAMPS, TABLE } from '../../../src/features/supper/rules/tables';
import { note, press, scene, sheet, spell, while_, type Rune } from '../cuts';
import type { Section } from '../section';
import { H, W, type Shot } from '../shot';

const READY = 'day 8; teach; way 1; mana 999';
/** The square with the table out, everybody in their place and waiting for him. */
const SERVED = 'area hill; clock 17:10; wait 2; clock 18:00; wait 2; area town; tp 27.6 17.4; face n; wait 2';
/** On the table, and slowly nearer. */
const table = (zoom: number, up = 20) => (_: Shot, t: number): { x: number; y: number; zoom: number } => ({ x: TABLE.x, y: TABLE.y - up, zoom: zoom + t * 0.02 });
const hour = (s: Shot): void => { note(s, { x: W / 2, y: H - 66 }, clockText(s.world.time.minutes), 1, { size: 40 }); };

/** A night monsters used to come on, now that they are gone, and no supper either. */
function quiet(s: Shot, script: string): void {
  s.hook.reset(1);
  s.hook.run('day 9; teach; area town; mana 999');
  s.world.defense.over = true;
  s.hook.run(`${script}; wait 2`);
}
/** He sits down with them, and the talk goes on to one of its lines. */
function talk(s: Shot, which: 'first' | 'later', line: number, on: number): void {
  s.hook.reset(1);
  s.hook.run(`${READY}; supper ${which}; ${SERVED}`);
  // what they bring up later has to have been seen: they are all at the table as he does it
  s.world.memory.gossips = true;
  for (const v of Object.values(s.world.villagers.byId)) v.met = true;
  if (which === 'later') s.hook.run('recall beat bramble-imp 2; recall lit-lantern');
  // the last page counts what he did, and this town is a fresh one: the numbers of a mage who has played these days
  s.world.story.tally.monsters = 64; s.world.memory.tally.helped = 9;
  for (const v of Object.values(s.world.villagers.byId)) v.friendship = 320;
  s.hook.step(1, { interact: true });
  for (let n = 0; n < 900 && s.hook.overlays() === 0; n++) s.hook.step(1);
  s.hook.step(60);
  // (the first press only ends the pan over the table)
  for (let n = 0; line > 0 && n <= line; n++) { s.hook.ui({ confirm: true }); s.hook.ui({ confirm: true }); s.hook.step(40); }
  s.hook.step(on);
}
/** On through every line of the first one, until the last page is up and can be closed. */
function lastPage(s: Shot): void {
  talk(s, 'first', 0, 0);
  for (let n = 0; n < 60 && s.hook.overlays() > 1; n++) { s.hook.ui({ confirm: true }); s.hook.ui({ confirm: true }); s.hook.step(20); }
  s.hook.step(40);
}
/** Before one of the lanterns, those before it lit already. */
function lamp(s: Shot, i: number): void {
  const at = LAMPS[i];
  if (!at) return;
  s.hook.reset(1);
  s.hook.run(`${READY}; supper first; ${SERVED}; tp ${(at.x / TILE + (at.x < TABLE.x ? -2.2 : 2.2)).toFixed(2)} ${(at.y / TILE).toFixed(2)}; face ${at.x < TABLE.x ? 'e' : 'w'}`);
  s.world.supper.lit = LAMPS.map((_, k) => k < i);
}
const light = (rune: Rune) => press(spell(2, [rune]));

export const supper: Section = {
  id: 'supper', title: 'Supper in the square', tab: 'Supper in the square',
  pages: ['the-supper.md'],
  scenes: [
    scene({
      say: 'When the mage queen is gone, the attacks stop for good. No more bells in the night, and no more monsters at the gates.',
      cuts: [
        { setup: 'day 5; teach; way 1; area hall; siege won; mana 999; tp 11 6.4; face s', keys: () => ({ y: 0.7 }), look: s => ({ x: s.world.mage.x, y: s.world.mage.y - 40, zoom: 1.1 }) },
        { on: 'bells', ready: s => { quiet(s, 'clock 21:00; tp 24 17.4; face n'); }, keys: n => (n < 40 ? { y: -1 } : { x: -1 }) },
        { on: 'monsters', ready: s => { quiet(s, 'clock 21:20; tp 10 10; face w'); }, keys: () => ({ x: -0.6 }) },
      ],
      over: (s, i) => { if (i > 0) hour(s); },
      tail: 1.2,
    }),
    scene({
      say: 'Instead, every third evening, the town has supper in the square. At five they carry out the table, piece by piece. At six the bell rings, and everybody walks over.',
      cuts: [
        { setup: `${READY}; supper later; ${SERVED}; tp 27 19.4`, look: table(1.25) },
        { on: 'five', setup: `${READY}; supper later; area town; clock 16:59; tp 27 20.4; face n; wait 2`, speed: 1.6, look: table(1.2) },
        { on: 'six', setup: `${READY}; supper later; area hill; clock 17:10; wait 2; area town; clock 17:59; tp 27 20.4; face n; wait 40`, speed: 3, look: table(1.05) },
      ],
      over: (s, i) => {
        if (i > 0) hour(s);
        sheet(s, 40, 60, 'suppers', [0, 1, 2, 3].map(n => ({ text: `day ${s.world.time.day + n * EVERY}` })), while_(s, ['third'], ['five']), 200);
      },
      tail: 2.2,
    }),
    scene({
      say: 'Four lanterns stand around the table, and each one asks for its own element. Light all four before you sit down, and they all like you a little more.',
      cuts: [
        { setup: `${READY}; supper first; ${SERVED}; tp 27 19`, look: table(1.2) },
        { on: 'Light', ready: s => { lamp(s, 0); }, keys: light('fire'), look: table(1.2) },
        { on: 'four', nth: 2, ready: s => { lamp(s, 1); }, keys: light('water'), look: table(1.2) },
        { on: 'sit', ready: s => { lamp(s, 2); }, keys: light('earth'), look: table(1.2) },
        { on: 'like', ready: s => { lamp(s, 3); }, keys: light('wind'), look: table(1.2) },
      ],
      tail: 1.8,
    }),
    scene({
      say: 'Sit down with them, and they talk. The first supper is the last scene of the story, and after it comes the last page.',
      cuts: [
        { setup: `${READY}; supper first; ${SERVED}`, ready: s => { s.world.supper.lit = LAMPS.map(() => true); }, keys: press({ 24: { interact: true } }), look: table(1.4) },
        { on: 'they', ready: s => { talk(s, 'first', 1, 10); }, shown: true },
        { on: 'first', ready: s => { talk(s, 'first', 2, 30); }, shown: true },
        { on: 'story', ready: s => { talk(s, 'first', 5, 30); }, shown: true },
        { on: 'after', ready: lastPage, shown: true },
      ],
      tail: 2.4,
    }),
    scene({
      say: 'The later ones are all a little different. They bring up what they saw you do, or they just talk among themselves.',
      cuts: [
        { ready: s => { talk(s, 'later', 0, 10); }, shown: true },
        { on: 'bring', ready: s => { talk(s, 'later', 1, 20); }, shown: true },
        { on: 'talk', ready: s => { talk(s, 'later', 4, 20); }, shown: true },
      ],
      tail: 2.6,
    }),
    scene({
      say: 'Then it is nine o\'clock, and everybody walks home. The story is over, but the game goes on.',
      cuts: [
        { ready: s => { talk(s, 'later', 0, 0); for (let n = 0; n < 60 && s.hook.overlays() > 0; n++) { s.hook.ui({ confirm: true }); s.hook.ui({ confirm: true }); s.hook.step(1); } }, look: table(1.1) },
        { on: 'game', ready: s => { quiet(s, 'clock 9:30; tp 20 16; face e'); }, keys: () => ({ x: 0.8 }) },
      ],
      over: (s, i) => { if (i === 0) hour(s); },
      tail: 2.4,
    }),
  ],
};
