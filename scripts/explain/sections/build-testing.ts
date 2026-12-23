// "Build and testing": the builds, the bot's week, the browser tests, old code beside new, and jumping in. Tab "Build and testing".
import { Bot } from '../../../src/dev/bot';
import { playWeek } from '../../../src/dev/week';
import { newGame, type World } from '../../../src/game/world';
import { must } from '../../../src/must';
import { note, press, scene, spell, while_ } from '../cuts';
import type { Section } from '../section';
import { COLORS, ease, H, W, type Point, type Shot } from '../shot';

const TOWN = 'day 1; area town; teach; clock 9:30; mana 999; tp 24 17.4; face n; wait 2';

// ---- the bot's week, played whole before it is shown ----

/** From when on each day of the bot's week is shown (minutes): by day on most, after dark on the raid nights. */
const FROM: Readonly<Record<number, number>> = { 1: 13 * 60, 2: 10 * 60, 3: 11 * 60, 4: 21 * 60 + 40, 5: 9 * 60 + 30, 6: 12 * 60, 7: 21 * 60 + 40 };
/** Steps between two kept moments, and how many are kept of a day. */
const EVERY = 6, KEPT = 26;
let week: { moments: World[][]; steps: number } | null = null;
function botWeek(): { moments: World[][]; steps: number } {
  if (week) return week;
  const world = newGame(1), bot = new Bot(world), moments: World[][] = Array.from({ length: 7 }, () => []);
  let n = 0;
  playWeek(bot, { watch: () => {
    const day = moments[world.time.day - 1], from = FROM[world.time.day];
    if (day && from !== undefined && day.length < KEPT && world.time.minutes >= from && n++ % EVERY === 0) day.push(structuredClone(world));
  } });
  return week = { moments, steps: bot.tally.steps };
}
/** Put the game in the moment of the bot's week that is due `t` seconds in, of `secs`. */
function showWeek(s: Shot, t: number, secs: number): void {
  const { moments } = botWeek(), at = Math.min(6.999, Math.max(0, t / secs * 7)), day = must(moments[Math.floor(at)], 'a day of the week');
  const moment = day[Math.floor(at % 1 * day.length)];
  if (moment) Object.assign(s.world, structuredClone(moment));
}

// ---- two pictures of the game side by side ----

const HALF = { w: 600, h: 520, y: 40, left: 30, right: W - 630 };
let old: HTMLCanvasElement | null = null;
/** Where a spot of the map is in the right picture. */
function inRight(s: Shot, x: number, y: number, h: number): Point {
  const p = s.spot(x, y, h);
  return { x: p.x - W / 2 + HALF.right + HALF.w / 2, y: p.y - H / 2 + HALF.y + HALF.h / 2 };
}

/** The keys a shot's keyboard shows, each with the steps it is held down. */
const KEYS: ReadonlyArray<{ label: string; from: number; to: number }> = [
  { label: 'D', from: 0, to: 22 }, { label: 'U', from: 25, to: 30 }, { label: 'U', from: 31, to: 36 }, { label: 'Space', from: 36, to: 52 }];

export const buildTesting: Section = {
  id: 'build-testing', title: 'Build and testing', tab: 'Build and testing',
  pages: ['build.md', 'testing.md', 'releases.md', 'verification-tools.md'],
  scenes: [
    scene({
      say: 'One set of code makes every version of the game: the web page, a test build with extra tools, a Windows app and an Android app.',
      cuts: [{ setup: TOWN, hud: 1, keys: n => (n < 60 ? { y: -1 } : n < 260 ? { x: 1 } : { y: 1 }) }],
      over: s => {
        const k = ease(s.t, s.at('web') - 0.5, 0.5);
        if (k <= 0) return;
        s.c.fillStyle = COLORS.night; s.c.globalAlpha = k; s.c.fillRect(0, 0, W, H); s.c.globalAlpha = 1;
        const w = 480, h = 270;
        ([['web page', 'web'], ['test build', 'test'], ['Windows app', 'windows'], ['Android app', 'android']] as const).forEach(([name, word], i) => {
          const g = while_(s, [word]);
          if (g <= 0) return;
          const x = W / 2 + (i % 2 ? 24 : -24 - w), y = 24 + Math.floor(i / 2) * 344 + (1 - g) * 40;
          s.c.globalAlpha = g;
          s.paper(x - 8, y - 8, w + 16, h + 62);
          s.whole(x, y, w, h, true);
          s.text(name, x + w / 2, y + h + 26, { size: 30, title: true, align: 'center' });
          s.c.globalAlpha = 1;
        });
      },
      tail: 1.6,
    }),
    scene({
      say: 'The rules run without a screen, so the tests can play them very fast. One of them is a bot that plays the whole first week, night raids and all.',
      cuts: [
        { setup: 'area forest; teach; clock 11:00; mana 999; tp 25.5 11.8; face e; monster capling 29 11.8; monster bramble-imp 29.6 13; wait 2', speed: s => 1 + 4 * ease(s.t, s.at('fast') - 0.6, 0.8), keys: press({ ...spell(30, ['fire']), ...spell(120, ['fire']), ...spell(200, ['water']), ...spell(290, ['fire']) }) },
        { on: 'bot', speed: 0, each: (s, t) => { showWeek(s, t, s.secs - s.at('bot') - 0.6); s.hook.redraw(); } },
      ],
      over: (s, i) => {
        if (i === 0) return;
        note(s, { x: W / 2, y: 60 }, `the bot, day ${s.world.time.day}`, 1, { size: 44, fill: COLORS.gold });
        note(s, { x: W / 2, y: H - 66 }, `${botWeek().steps.toLocaleString('en-US')} steps`, while_(s, ['whole']), { size: 36 });
      },
      tail: 2.2,
    }),
    scene({
      say: 'Other tests open the real game in a browser, press the keys, and touch the buttons.',
      cuts: [
        { setup: TOWN, hud: 1 },
        { on: 'press', hud: 1, keys: press({ ...spell(26, ['fire', 'fire']) }, n => (n < 22 ? { x: 1 } : {})) },
        { on: 'touch', hud: 1, speed: 0, ready: s => { const b = s.hook.touchButtons().find(q => q.id === 'dodge') ?? s.hook.touchButtons()[0]; if (b) s.hook.holdFinger({ x: b.x, y: b.y }); }, each: s => { s.hook.live(2); } },
      ],
      over: (s, i) => {
        if (i === 1) KEYS.forEach((k, n) => { s.key(k.label, 440 + n * 100, 40, s.steps >= k.from && s.steps < k.to, 70); });
      },
      tail: 1.8,
    }),
    scene({
      say: 'When a change should leave the game alone, one more tool plays the old code and the new, step by step, and stops at the first difference.',
      cuts: [
        { setup: TOWN, keys: n => (n < 60 ? { y: -1 } : { x: Math.floor((n - 60) / 70) % 2 ? -1 : 1 }) },
        { on: 'first', speed: 0, ready: s => { const v = s.world.areas.town?.actors.find(a => a.id === 'fen'); if (v) { v.x -= 20; v.y += 70; } s.hook.redraw(); } },
      ],
      over: (s, i) => {
        s.cam = { zoom: 1, x: W / 2, y: H / 2 };
        old ??= document.createElement('canvas');
        if (i === 0) { old.width = HALF.w; old.height = HALF.h; s.picture(0, must(old.getContext('2d'), 'a second picture'), 0, 0, HALF.w, HALF.h); }
        s.c.fillStyle = COLORS.night; s.c.fillRect(0, 0, W, H);
        for (const x of [HALF.left, HALF.right]) s.paper(x - 8, HALF.y - 8, HALF.w + 16, HALF.h + 66);
        s.c.drawImage(old, HALF.left, HALF.y); s.picture(0, s.c, HALF.right, HALF.y, HALF.w, HALF.h);
        s.text('old code', HALF.left + HALF.w / 2, HALF.y + HALF.h + 28, { size: 34, title: true, align: 'center' });
        s.text('new code', HALF.right + HALF.w / 2, HALF.y + HALF.h + 28, { size: 34, title: true, align: 'center' });
        const v = s.world.areas.town?.actors.find(a => a.id === 'fen');
        if (i === 1 && v) s.ring(inRight(s, v.x, v.y, 20), 60, ease(s.t, s.at('first') + 0.2, 0.5), COLORS.hp);
        note(s, { x: W / 2, y: H - 44 }, i === 0 ? `step ${s.steps}` : `step ${s.steps}: not the same`, 1, { size: 36, fill: i === 0 ? COLORS.cream : COLORS.gold });
      },
      tail: 1.8,
    }),
    scene({
      say: 'And anything new gets a place to jump to. Pick it from the menu in the test build, and you are standing right beside it.',
      cuts: [{ setup: '', ready: s => { s.hook.title(); }, shown: true, each: s => {
        const jump = Math.round(s.at('place') * 30), pick = Math.round(s.at('menu') * 30), there = Math.round(s.at('standing') * 30);
        if (s.frame === jump - 14) s.hook.ui({ down: true });
        if (s.frame === jump || s.frame === pick || s.frame === there) s.hook.ui({ confirm: true });
        if (s.frame === pick - 24 || s.frame === pick - 12) s.hook.ui({ down: true });
      } }],
      tail: 2.4,
    }),
  ],
};
