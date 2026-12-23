// "The loop, the World and the step": how the game runs at all. Tab "Loop, World and step" of the shareable doc.
import worldSource from '../../../src/game/world.ts?raw';
import type { Intent } from '../../../src/game/intent';
import { clockText } from '../../../src/game/calendar';
import { TILE } from '../../../src/game/area';
import { must } from '../../../src/must';
import type { Section } from '../section';
import { COLORS, ease, FPS, H, mix, W, type Point, type Shot } from '../shot';

type Keys = (step: number) => Partial<Intent>;
const num = (n: number): string => Math.round(n).toLocaleString('en-US');

/** The systems stepWorld runs, in its order, read from the code itself. */
const ORDER = [...must(/export function stepWorld[\s\S]*?\n}/.exec(worldSource)?.[0], 'stepWorld in world.ts').matchAll(/^ {2}(\w+)\(world/gm)].map(m => m[1] ?? '');

/** The loop as four boxes along the bottom: keys, the step, its events, the picture. `k` brings each in; `w`, `a`, `s`, `d`, `cast` are the keys held. */
function loop(s: Shot, k: { keys: number; step: number; events?: number; picture: number }, held: { x: number; y: number; cast?: boolean }): void {
  const c = s.c, y = 548, h = 142, boxes = k.events === undefined ? 3 : 4, w = 236, gap = 66, left = (W - boxes * w - (boxes - 1) * gap) / 2;
  const box = (i: number, on: number, name: string, inside: (x: number) => void): void => {
    if (on <= 0) return;
    const x = left + i * (w + gap), dy = (1 - on) * 24;
    c.save(); c.globalAlpha = on; c.translate(0, dy);
    s.paper(x, y, w, h);
    s.text(name, x + w / 2, y + 26, { size: 28, title: true, align: 'center' });
    inside(x);
    c.restore();
    if (i > 0) s.arrow(x - gap + 10, y + h / 2, gap - 20, on);
  };
  box(0, k.keys, 'keys', x => {
    const at = x + w / 2 - 98;
    s.key('W', at + 48, y + 44, held.y < 0, 38); s.key('A', at, y + 88, held.x < 0, 38); s.key('S', at + 48, y + 88, held.y > 0, 38); s.key('D', at + 96, y + 88, held.x > 0, 38);
    s.key('K', at + 156, y + 66, held.cast ?? false, 38);
  });
  box(1, k.step, 'one step', x => { s.text(num(s.world.step), x + w / 2, y + 82, { size: 46, title: true, align: 'center', color: COLORS.wood }); });
  const events = k.events;
  if (events !== undefined) box(2, events, 'events', x => {
    s.events.filter(e => s.t - e.t < 2.4).slice(-2).forEach((e, i) => { s.text(e.e.type, x + w / 2, y + 66 + i * 34, { size: 24, align: 'center' }); });
  });
  box(boxes - 1, k.picture, 'picture', x => { c.fillStyle = COLORS.ink; c.fillRect(x + 46, y + 42, w - 92, 84); s.whole(x + 50, y + 46, w - 100, 76); });
}

/** The imp the scene's setup stood there (the forest has others of its own). */
const foe = (s: Shot): { id: string; x: number; y: number; hp: number; maxHp: number } | undefined => s.world.areas[s.world.mage.area]?.actors.find(a => a.id.startsWith('dev:'));

/** A stroll in the town: up the road, over the square, back down. */
const stroll: Keys = n => { const k = n % 330; return k < 75 ? { y: -1 } : k < 150 ? { x: 1 } : k < 165 ? {} : k < 240 ? { x: -1, y: 0 } : { x: 0, y: 1 }; };
/** One fireball: the fire rune, then cast. */
const fireball: Keys = n => (n === 3 ? { rune: 0 } : n === 8 ? { cast: true } : {});
/** Water, thrown at whoever he has locked on to. */
const answer: Keys = n => (n === 1 ? { lock: true } : n === 3 ? { rune: 1 } : n === 8 ? { cast: true } : {});
/** The two runs of the last scene but one: a dance round an imp with three casts in it. */
const duel: Keys = n => {
  const k = n % 90, way = Math.floor(n / 45) % 4, walk = [{ y: -1 }, { x: -1 }, { y: 1 }, { x: 1 }][way] ?? {};
  if (n === 2) return { lock: true };
  if (k === 10) return { rune: 0 };
  if (k === 16) return { cast: true };
  return k > 44 ? walk : {};
};

const GLADE = 'area forest; teach; regrow; clock 16:20; tp 25.5 11.8; face e; mana 84; monster bramble-imp 29.6 11.8; calm; wait 2';

/** The town as the rules have it: the map of characters the dev build prints, laid where the ground lies in the picture. */
function rulesView(s: Shot): void {
  const c = s.c, tint: Partial<Record<string, string>> = { '#': '#a39cd0', '%': '#7fa08c', '.': '#7fae84', ':': '#d6a468', '=': '#d6a468', '~': '#6fb0e8', g: '#d8f08a', '>': '#c8a8ff' };
  c.fillStyle = COLORS.night; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle'; s.font(48, true);
  s.hook.map().split('\n').forEach((row, ty) => { [...row].forEach((ch, tx) => {
    const p = s.spot((tx + 0.5) * TILE, (ty + 0.5) * TILE);
    if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30 || '@m*'.includes(ch)) return;
    c.fillStyle = tint[ch] ?? '#8a86a8'; c.fillText(ch, p.x, p.y);
  }); });
  // whoever is there, by the numbers the World holds: a box, and nothing else
  const m = s.world.mage, body = (x: number, y: number, name: string, colour: string): void => {
    const a = s.spot(x - 13, y, 40), b = s.spot(x + 13, y);
    c.fillStyle = COLORS.night; c.fillRect(a.x - 6, a.y - 6, b.x - a.x + 12, b.y - a.y + 12);
    c.strokeStyle = colour; c.lineWidth = 4; c.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    s.text(name, (a.x + b.x) / 2, a.y - 24, { color: colour, align: 'center', size: 28 });
  };
  body(m.x, m.y, 'mage', '#8fc1ff');
  for (const a of s.world.areas[m.area]?.actors ?? []) if (a.kind === 'monster' && a.hp > 0) body(a.x, a.y, a.id.startsWith('dev:') ? `imp  hp ${a.hp}` : '', '#ff9d8a');
  for (const shot of s.world.spells.shots) { const p = s.spot(shot.x, shot.y, 16); c.fillStyle = COLORS.gold; c.fillRect(p.x - 9, p.y - 9, 18, 18); }
}

/** Events that are not about the fireball: the press before it, and what a first fireball teaches him. */
const ASIDE: readonly string[] = ['rune-pressed', 'spell-discovered', 'granted', 'monster-noticed'];
/** The events that came so far, as slips of paper down the right side. */
function slips(s: Shot, from: number, lit: (type: string) => boolean): void {
  const seen = s.events.filter(e => e.t >= from && !ASIDE.includes(e.e.type));
  seen.slice(-7).forEach((e, i) => {
    const k = ease(s.t, e.t, 0.2), x = mix(W + 20, 912, k), y = 70 + i * 62;
    s.paper(x, y, 328, 52, lit(e.e.type) ? COLORS.gold : COLORS.cream);
    s.text(e.e.type + ('amount' in e.e ? `  ${e.e.amount}` : ''), x + 18, y + 26, { size: 28 });
  });
}

/** The first run of the "same game" scene, kept to be laid beside the second. */
let first: Array<{ picture: ImageBitmap; world: string; dice: number } | null> = [];
const HALF = { w: 588, h: 430, y: 84 };
let castStep = 0, cut = -1, firstRun = true;

export const loopWorldStep: Section = {
  id: 'loop-world-step', title: 'The loop, the World and the step', tab: 'Loop, World and step',
  pages: ['loop.md', 'world.md', 'events.md', 'saves.md'],
  scenes: [
    {
      say: 'This is Spellhaven, running. Sixty times a second it does the same small thing: it reads your keys, moves the game on by one step, and draws what it finds.',
      setup: 'area town; teach; clock 17:10; tp 25 19.6; face n; wait 2',
      play(s) {
        // the game's own speed, then slow enough to see each step
        const slow = ease(s.t, s.at('reads') - 0.5, 0.6) * (1 - ease(s.t, s.at('finds') + 0.3, 0.3));
        s.run(mix(1, 0.1, slow), stroll);
      },
      draw(s) {
        s.look(s.world.mage.x, s.world.mage.y, 20, 1 + 0.12 * ease(s.t, s.at('sixty'), 1.2));
        s.picture(1 - ease(s.t, s.at('sixty') - 0.3, 0.5));
        const now = stroll(Math.max(0, s.steps - 1));
        loop(s, { keys: ease(s.t, s.at('reads')), step: ease(s.t, s.at('moves')), picture: ease(s.t, s.at('draws')) }, { x: now.x ?? 0, y: now.y ?? 0 });
        const k = ease(s.t, s.at('sixty')) * (1 - ease(s.t, s.at('reads') - 0.2));
        if (k > 0) { s.c.globalAlpha = k; s.paper(W / 2 - 150, 566, 300, 104); s.text(num(s.world.step), W / 2, 604, { size: 50, title: true, align: 'center', color: COLORS.wood }); s.text('60 steps a second', W / 2, 646, { align: 'center' }); s.c.globalAlpha = 1; }
      },
    },
    {
      say: "Everything that can change sits in one plain object, called the World. The mage and his mana. The imp's health. The time of day. Write it out as text, and that text is your save file.",
      setup: GLADE,
      play(s) { s.run(0.5); },
      draw(s) {
        const m = s.world.mage, f = must(foe(s), 'the imp'), save = ease(s.t, s.at('write'), 0.6);
        s.look((m.x + f.x) / 2, m.y, 26, 1 + 0.35 * ease(s.t, 0.3, 2.5));
        s.picture();
        const title = ease(s.t, s.at('object')) * (1 - save);
        if (title > 0) { s.c.globalAlpha = title; s.paper(40, 40, 220, 66); s.text('World', 150, 74, { size: 40, title: true, align: 'center' }); s.c.globalAlpha = 1; }
        const him = s.spot(m.x, m.y, 44), it = s.spot(f.x, f.y, 36), said = s.at('mana');
        s.tag(him, { x: him.x - 340, y: him.y - 150 }, 'mage', [{ text: `x ${num(m.x)}   y ${num(m.y)}` }, { text: `hp ${m.hp}` }, { text: `mana ${m.mana}`, lit: s.t > said }], ease(s.t, s.at('mage')) * (1 - save));
        s.tag(it, { x: it.x - 70, y: it.y - 230 }, 'bramble-imp', [{ text: `hp ${f.hp} / ${f.maxHp}`, lit: s.t > s.at('health') }], ease(s.t, s.at("imp's")) * (1 - save));
        s.tag({ x: 1130, y: 40 }, { x: 1010, y: 40 }, 'time', [{ text: `day ${s.world.time.day}` }, { text: clockText(s.world.time.minutes), lit: true }], ease(s.t, s.at('time')) * (1 - save));
        if (save > 0) {
          const text = JSON.stringify(s.world, null, 1), lines = text.split('\n'), x = mix(W + 20, 560, save);
          s.paper(x, 40, 680, 640);
          s.c.save(); s.c.beginPath(); s.c.rect(x + 8, 124, 664, 548); s.c.clip();
          const down = Math.max(0, s.t - s.at('write') - 0.3) * 420;
          for (let i = Math.floor(down / 28); i < Math.min(lines.length, Math.floor(down / 28) + 22); i++) s.text(lines[i] ?? '', x + 28, 146 + i * 28 - down, { size: 24 });
          s.c.restore();
          s.text('save file', x + 28, 82, { size: 40, title: true });
          s.text(`${num(JSON.stringify(s.world).length / 1024)} KB`, x + 652, 82, { size: 34, title: true, align: 'right', color: COLORS.wood });
        }
      },
    },
    {
      say: 'One function moves it on: step World. It runs every system once, always in the same order. The clock, the mage, his spells, the weather, the monsters, the drops.',
      written: [['step World', 'stepWorld']],
      setup: `${GLADE}; weather rain; monster bramble-imp 28.6 13.4; wait 30`,
      play(s) {
        const flying = s.world.spells.shots.length > 0 && (s.world.spells.shots[0]?.x ?? 0) > s.world.mage.x + 48;
        const start = s.at('order') - 0.9;
        s.run(flying ? 0.02 : s.t > start ? 0.9 : 0.35, n => { if (castStep === 0 && s.t > start) castStep = n; return castStep ? fireball(n - castStep + 3) : {}; });
      },
      draw(s) {
        const m = s.world.mage, f = must(foe(s), 'the imp');
        s.look(m.x + 10, m.y, 10, 1.3);
        s.picture();
        const named: Array<[string, string, Point | null, number]> = [
          ['clock', 'stepTime', null, 0], ['mage', 'stepMage', s.spot(m.x, m.y, 22), 66], ['spells', 'stepSpells', s.world.spells.shots[0] ? s.spot(s.world.spells.shots[0].x, s.world.spells.shots[0].y, 18) : null, 50],
          ['weather', 'stepWeather', null, 0], ['monsters', 'stepMonsters', s.spot(f.x, f.y, 18), 62], ['drops', 'stepDrops', s.world.drops.list[0] ? s.spot(s.world.drops.list[0].x, s.world.drops.list[0].y, 6) : null, 40]];
        const now = named.filter(([word]) => s.t >= s.at(word) - 0.08).at(-1);
        for (const [word, , at, r] of named) if (at && now?.[0] === word) s.ring(at, r, ease(s.t, s.at(word) - 0.08, 0.2));
        if (now?.[0] === 'clock') s.tag({ x: 1130, y: 40 }, { x: 1010, y: 40 }, 'time', [{ text: clockText(s.world.time.minutes), lit: true }], ease(s.t, s.at('clock') - 0.08, 0.2));
        if (now?.[0] === 'weather') s.tag({ x: 1130, y: 40 }, { x: 1010, y: 40 }, 'weather', [{ text: s.world.weather.today, lit: true }], ease(s.t, s.at('weather') - 0.08, 0.2));
        // the systems, as the code lists them: a quick run through all, then a stop at each one named
        const k = ease(s.t, s.at('function'), 0.4), x = mix(-400, 40, k), high = 600, sweep = (s.t - s.at('runs')) / (s.at('order') + 0.3 - s.at('runs'));
        const line = now ? ORDER.indexOf(now[1]) : Math.max(0, Math.min(1, sweep)) * (ORDER.length - 1), show = Math.max(5.5, Math.min(ORDER.length - 6.5, line));
        s.paper(x, 60, 352, high);
        s.text('stepWorld', x + 24, 100, { size: 38, title: true });
        s.text(String(ORDER.length), x + 328, 100, { size: 34, title: true, align: 'right', color: COLORS.wood });
        s.c.save(); s.c.beginPath(); s.c.rect(x + 8, 136, 336, high - 84); s.c.clip();
        ORDER.forEach((name, i) => {
          const y = 392 + (i - show) * 42, on = Math.round(line) === i && s.t > s.at('runs');
          if (y < 100 || y > 700) return;
          if (on) { s.c.fillStyle = COLORS.gold; s.c.fillRect(x + 10, y - 19, 332, 38); }
          s.text(name, x + 24, y, { size: 28, color: on ? COLORS.ink : COLORS.muted });
        });
        s.c.restore();
      },
    },
    {
      say: 'None of that code draws anything, or plays a sound. It only reports what happened, as events. The screen hears them, and answers with flames, a shake and a thud.',
      setup: GLADE,
      play(s) {
        const again = s.at('screen') - 0.1;
        if (s.t >= again && s.t - again < 1 / FPS) { s.stand(GLADE); s.steps = 0; }
        // both times the fireball lands on a word: about 60 steps from the press to the hit
        s.run(s.t < again ? 58 / 60 / (s.at('reports') + 0.2) : s.t < s.at('flames') ? 58 / 60 / (s.at('flames') - again) : 0.45, fireball);
      },
      draw(s) {
        const m = s.world.mage, again = s.at('screen') - 0.1, wipe = ease(s.t, again, 0.5) * W;
        s.look(m.x + 175, m.y, 14, 1.3);
        s.picture();
        if (wipe < W) {
          s.c.save(); s.c.beginPath(); s.c.rect(wipe, 0, W - wipe, H); s.c.clip();
          rulesView(s);
          s.c.restore();
          if (wipe > 0) { s.c.fillStyle = COLORS.cream; s.c.fillRect(wipe - 4, 0, 8, H); }
        }
        slips(s, s.t < again ? 0 : again, type => s.t > again && type === 'actor-hurt');
      },
    },
    {
      say: "Even the dice are in the World. So the same start and the same keys always give the same game. That's how the tests and the replays can trust it.",
      setup: 'area forest; teach; clock 16:20; tp 25.5 11.8; face e; mana 100; monster bramble-imp 29.6 11.8; monster bramble-imp 28.4 13.6; wait 2',
      async prepare(s) {
        // the first run, kept as pictures: the second is played beside it while filming
        first = []; firstRun = true;
        const setup = this.setup, frames = Math.round(s.secs * FPS), off = Object.assign(document.createElement('canvas'), { width: HALF.w, height: HALF.h }), c = must(off.getContext('2d'), 'a 2D canvas');
        for (let i = 0; i < frames; i++) {
          s.run(1, duel);
          if (!s.wanted(i)) { first.push(null); continue; }
          s.hook.redraw();
          await new Promise<void>(r => requestAnimationFrame(() => r()));
          s.picture(0, c, 0, 0, HALF.w, HALF.h);
          first.push({ picture: await createImageBitmap(off), world: JSON.stringify(s.world), dice: s.world.rng.s });
        }
        s.stand(setup); s.steps = 0; s.events = []; s.sounds = []; firstRun = false;
      },
      play(s) { if (!firstRun) s.run(1, duel); },
      draw(s) {
        const c = s.c, was = must(first[s.frame], 'the first run at this frame'), same = was.world === JSON.stringify(s.world);
        if (!same) throw new Error(`the two runs came apart at frame ${s.frame}`);
        c.fillStyle = COLORS.night; c.fillRect(0, 0, W, H);
        const L = 40, R = W - 40 - HALF.w;
        for (const x of [L, R]) { c.fillStyle = COLORS.cream; c.fillRect(x - 5, HALF.y - 5, HALF.w + 10, HALF.h + 10); }
        c.drawImage(was.picture, L, HALF.y); s.picture(0, c, R, HALF.y, HALF.w, HALF.h);
        s.text('first time', L, 46, { size: 34, title: true, color: COLORS.cream });
        s.text('second time', R, 46, { size: 34, title: true, color: COLORS.cream });
        for (const [x, dice] of [[L, was.dice], [R, s.world.rng.s]] as const) {
          s.paper(x + HALF.w / 2 - 190, 536, 380, 66, s.t > s.at('dice') && s.t < s.at('start') ? COLORS.gold : COLORS.cream);
          s.text('dice', x + HALF.w / 2 - 170, 569, { size: 28, color: COLORS.muted }); s.text(num(dice), x + HALF.w / 2 + 172, 569, { size: 30, title: true, align: 'right' });
        }
        const k = ease(s.t, s.at('same', 2) - 0.1), now = duel(Math.max(0, s.steps - 1)), casting = (s.steps - 1) % 90 >= 16 && (s.steps - 1) % 90 < 26, y = 626, at = W / 2 - 118;
        if (k > 0) { c.globalAlpha = k; [['W', now.y === -1], ['A', now.x === -1], ['S', now.y === 1], ['D', now.x === 1], ['K', casting]].forEach(([name, down], i) => { s.key(String(name), at + i * 48, y, down === true, 44); }); c.globalAlpha = 1; }
        const eq = ease(s.t, s.at('same', 3), 0.25);
        if (eq > 0) { c.globalAlpha = eq; s.paper(W / 2 - 46, HALF.y + HALF.h / 2 - 46, 92, 92, COLORS.gold); s.text('=', W / 2, HALF.y + HALF.h / 2 + 2, { size: 76, title: true, align: 'center' }); c.globalAlpha = 1; }
      },
    },
    {
      say: 'Keys in, one step, events out, and a picture. Every other system plugs into that loop.',
      setup: GLADE,
      tail: 1.3,
      play(s) {
        const cuts: Array<[number, string]> = [[0, ''], [s.at('every') - 0.05, 'day 6; floor 6; teach; wait 40'], [s.at('system') + 0.05, 'day 7; area town; teach; weather storm; tp 33 16; clock 20:58; wait 200'], [s.at('into'), 'day 7; teach; area hall']];
        const i = cuts.filter(([t]) => s.t >= t).length - 1, script = cuts[i]?.[1] ?? '';
        if (i !== cut) {
          cut = i;
          if (script) s.stand(script);
          // she has said her piece to him before, so the duel goes straight on
          if (i === 3) { s.world.duel.met = true; s.hook.run('walk n 100; wait 150'); }
          s.steps = 0; s.events = [];
        }
        const keys: Keys = n => (i === 0 ? n < 40 ? { y: -1 } : fireball(n - 40) : i === 3 ? answer(n) : { x: 1, ...fireball(n) });
        s.run(1, keys);
      },
      draw(s) {
        const m = s.world.mage, zoom = 1.12;
        s.look(m.x, m.y + (cut === 3 ? 90 : 0), 0, zoom);
        s.picture();
        const n = s.steps - 1, held = cut === 0 ? { x: 0, y: n < 40 ? -1 : 0, cast: n >= 46 && n < 54 } : { x: cut === 3 ? 0 : 1, y: 0, cast: n >= 6 && n < 14 };
        loop(s, { keys: ease(s.t, 0, 0.25), step: ease(s.t, s.at('one'), 0.25), events: ease(s.t, s.at('events'), 0.25), picture: ease(s.t, s.at('picture'), 0.25) }, held);
      },
    },
  ],
};
