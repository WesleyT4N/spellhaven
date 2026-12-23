// "The script": one file of words, names filled in, the editor page, the two commands, and the check. Tab "The script".
import script from '../../../script/script.json';
import { TILE } from '../../../src/game/area';
import { must } from '../../../src/must';
import { note, scene, strip, while_ } from '../cuts';
import type { Screen, Section } from '../section';
import { COLORS, ease, H, mix, W, type Shot } from '../shot';

const HELLO = 'villager.maren.hello';
const LINES = new Map(Object.entries(script).map(([id, l]) => [id, l] as const));
const first = (id: string): string => must(LINES.get(id)?.[0], `the line ${id}`);
/** What is typed over Maren's hello in the editor, a word at a time. */
const TYPED = 'Oh, {name}! You found us. I\'m Maren, I run the inn. Come in, come in.'.split(' ');

/** The mage before Maren, who has just begun to speak. */
function hello(s: Shot): void {
  s.hook.reset(1);
  s.hook.run('day 1; area town; clock 9:30; tp 21.3 13.6; face n; wait 2');
  const v = s.world.villagers.byId.maren; if (v) v.met = false;
  s.hook.step(1, { interact: true });
}
/** A piece of the script file, in the file's own words. */
function file(s: Shot, ids: readonly string[], x: number, y: number, wide: number, k: number, lit?: string): void {
  if (k <= 0) return;
  const at = mix(W + 20, x, k), rows = ids.flatMap(id => [{ id, text: `"${id}"`, name: true }, ...wrap(s, `"${first(id)}"`, wide - 70).map(text => ({ id, text, name: false }))]);
  s.paper(at, y, wide, rows.length * 34 + 84);
  s.text('script.json', at + 22, y + 32, { size: 32, title: true });
  rows.forEach((r, i) => {
    if (r.id === lit) { s.c.fillStyle = COLORS.gold; s.c.fillRect(at + 8, y + 58 + i * 34, wide - 16, 34); }
    s.text(r.text, at + (r.name ? 22 : 46), y + 76 + i * 34, { size: 24, color: r.name ? COLORS.wood : COLORS.ink });
  });
}
function wrap(s: Shot, text: string, wide: number): string[] {
  const out: string[] = [];
  let row = '';
  for (const w of text.split(' ')) { const next = row ? `${row} ${w}` : w; if (row && s.width(next, 24) > wide) { out.push(row); row = w; } else row = next; }
  return [...out, row];
}

export const theScript: Section = {
  id: 'the-script', title: 'The script', tab: 'The script',
  pages: ['script.md'],
  scenes: [
    scene({
      say: 'The words of the story live in one file. What a villager says is never written in the code.',
      cuts: [{ ready: hello, hud: 1 }],
      over: s => { file(s, ['card.home', HELLO, 'villager.fen.hello'], 560, 40, 690, while_(s, ['one']), s.t > s.at('villager') ? HELLO : undefined); },
      tail: 1.5,
    }),
    scene({
      say: 'Each line has a name. The code asks for the name and gets the words back, with your town and your mage filled in.',
      cuts: [
        { setup: 'day 1; area town; clock 9:30; tp 21.3 14; face n; wait 2', look: () => ({ x: 23 * TILE, y: 14 * TILE, zoom: 1.15 }) },
        { on: 'gets', ready: hello, hud: 1 },
      ],
      over: s => {
        file(s, [HELLO], 40, 40, 760, while_(s, ['line']), s.t > s.at('name') ? HELLO : undefined);
        note(s, { x: 1010, y: 90 }, `{name} is ${s.world.story.mage}`, while_(s, ['mage']), { size: 32, fill: COLORS.gold });
      },
      tail: 1.8,
    }),
    scene({
      say: 'There is a page where you can change them. While you type, it shows the line just as the game will draw it.',
      screens: Object.fromEntries([['before', { page: 'editor', entry: HELLO }], ...TYPED.map((_, i): [string, Screen] => [`typed${i}`, { page: 'editor', entry: HELLO, typed: TYPED.slice(0, i + 1).join(' ') }])]),
      cuts: [{ setup: 'area town', speed: 0 }],
      over: s => {
        const from = s.at('while'), n = Math.min(TYPED.length - 1, Math.floor((s.t - from) / (s.secs - 1.6 - from) * TYPED.length));
        // from the whole page to the entry and the picture of the game beside it, then to that picture alone
        const k = ease(s.t, s.at('change'), 1.2), l = ease(s.t, s.at('shows'), 1.2);
        const x = mix(mix(0, 280, k), 806, l), y = mix(mix(0, 157, k), 222, l), w = mix(mix(1280, 1000, k), 474, l);
        s.screen(n < 0 ? 'before' : `typed${n}`, 0, 0, W, H, { x, y, w, h: w * H / W });
      },
      tail: 2.2,
    }),
    scene({
      say: 'Two commands keep the page and the game in step. One brings your changes in. One sends the game\'s lines out. If both sides changed, somebody has to choose.',
      screens: { page: { page: 'editor', entry: HELLO, typed: TYPED.join(' ') } },
      cuts: [{ ready: s => { hello(s); s.hook.step(140); }, hud: 1 }],
      over: s => {
        s.c.fillStyle = COLORS.night; s.c.fillRect(0, 0, W, H);
        const y = 150, h = 300, w = h * 16 / 9;
        s.paper(40, y - 8, w + 16, h + 74); s.screen('page', 48, y, w, h);
        s.paper(W - 56 - w, y - 8, w + 16, h + 74); s.picture(1, s.c, W - 48 - w, y, w, h);
        s.text('the page', 48 + w / 2, y + h + 34, { size: 32, title: true, align: 'center' });
        s.text('the game', W - 48 - w / 2, y + h + 34, { size: 32, title: true, align: 'center' });
        strip(s, [{ on: ['one'], text: 'script:pull  page to game' }, { on: ['one', 2], text: 'script:push  game to page' }], 590);
        note(s, { x: W / 2, y: 80 }, 'both changed: somebody chooses', while_(s, ['both']), { size: 36, fill: COLORS.gold });
      },
      tail: 1.6,
    }),
    scene({
      say: 'And a check reads every line, to be sure that it fits its box, and that none is missing.',
      cuts: [{ ready: hello, hud: 1 }],
      over: s => {
        const ids = [...LINES.keys()], at = Math.floor(ease(s.t, s.at('reads'), s.secs - s.at('reads') - 1) * (ids.length - 9)), k = while_(s, ['check']);
        if (k <= 0) return;
        const x = mix(W + 20, 640, k);
        s.paper(x, 40, 600, 9 * 42 + 92);
        s.text(`${Math.min(ids.length, at + 9)} of ${ids.length}`, x + 22, 74, { size: 32, title: true });
        ids.slice(at, at + 9).forEach((id, i) => {
          const y = 126 + i * 42;
          s.text(id, x + 60, y, { size: 24 });
          // a tick, drawn: the UI font has none
          s.c.strokeStyle = COLORS.good; s.c.lineWidth = 5; s.c.beginPath(); s.c.moveTo(x + 24, y); s.c.lineTo(x + 32, y + 8); s.c.lineTo(x + 46, y - 10); s.c.stroke();
        });
      },
      tail: 1.5,
    }),
  ],
};
