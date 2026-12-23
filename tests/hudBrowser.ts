// The HUD in a real (headless) browser: no part of it is drawn over another or runs off the screen, on every shape
// of screen the game allows, with the keyboard and with the touch buttons, in the moments that put the most on it.
// Needs `npm run build` first. The check itself is src/dev/hudCheck.ts. A new part of the HUD names itself with
// hudPart (src/scenes/hudParts.ts), and a moment that shows it joins MOMENTS here.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openGame } from '../scripts/drive';
import type { DevHook } from '../src/dev/hook';
import { REQUESTS } from '../src/game/data/requests';
import { must } from '../src/must';

/** Widths of the screen in game pixels, at its 384 rows: the narrowest there is (a phone held upright), 5:3, a phone on its side, the widest. */
const WIDTHS = [512, 640, 832, 896];
const longest = must([...REQUESTS].sort((a, b) => b.title.length - a.title.length)[0], 'a request');
/** Long messages, all at once. */
const MESSAGES = [`Request done: ${longest.title}. 45 gold, 20 XP and a heart with Maren.`, 'The inn bell rings. The villagers are heading inside.', 'You have not learned that shape yet.'];

/** A snapshot to start in, what to do there, and what to write into the game after it. */
interface Moment { name: string; from: string; run: string; edit?: (r: DevHook) => void }
const MOMENTS: readonly Moment[] = [
  { name: 'the longest spell name, skill points and the longest quest', from: 'town-morning', run: `teach; xp 900; mana 99; rune 1; rune 1; cast; wait 200; mana 99; rune 1; rune 1; job ${longest.id}; take ${longest.id}; track ${longest.id}; wait 2` },
  { name: 'the morning of a rainy raid day, both skies up', from: 'raid-day', run: 'weather rain; forecast fog; rune 1; wait 2' },
  { name: 'a brew on the bench', from: 'workshop', run: 'wait 5', edit: r => { const t = r.world.time, now = (t.day - 1) * 1440 + t.minutes; r.world.tower.brew = { recipe: 'healing', startedAt: now, readyAt: now + 720, ready: false }; } },
  { name: 'the day of a raid, charging the shield', from: 'shield-charge', run: 'rune 1; wait 2' },
  { name: 'a raid under the shield', from: 'raid-shield', run: 'wait 900; rune 1; wait 2' },
  { name: 'the boss of a raid under the shield', from: 'raid-shield', run: 'wait 900; monster briar-mother 30 12; rune 1; wait 2', edit: r => { const n = r.world.defense.night; if (n) n.boss = 'dev:1'; } },
  { name: 'the finished tower at dusk', from: 'spire', run: 'wait 5' },
  { name: 'the duel with the mage queen, a stone lit', from: 'queen', run: 'teach; rune 1; wait 2', edit: r => { const d = r.world.duel; d.phase = 'fight'; d.act = 'warn'; d.element = 'fire'; d.actT = 20; } },
  { name: 'the way to the story out of sight', from: 'forest', run: 'wait 5' },
];

mkdirSync('shots/e2e', { recursive: true });
const wrong: string[] = [];
/** One moment on every shape of screen, first with the keyboard and then with the touch buttons. */
async function check(m: Moment, k: number): Promise<void> {
  const game = await openGame({ outDir: 'shots/e2e', width: 640, height: 384 });
  try {
    await game.page.goto(`${game.url}#snapshot-${m.from}`);
    await game.page.reload();
    await game.page.waitForFunction(() => 'spellhaven' in window && window.spellhaven.scene() === 'play', undefined, { timeout: 60000 });
    await game.page.evaluate(() => window.spellhaven.manual(true));
    await game.run(m.run);
    for (const touch of [false, true]) {
      if (touch) await game.run('touch 60 200');
      // again after the touch, whose steps may have put it right
      if (m.edit) await game.hook(m.edit);
      for (const width of WIDTHS) {
        await game.page.setViewportSize({ width, height: 384 });
        await game.page.waitForFunction(w => window.spellhaven.screen().w === w, width);
        const clashes = await game.page.evaluate(messages => [...window.spellhaven.hudClashes(), ...window.spellhaven.hudClashes(messages).filter(c => c.a === 'toasts' || c.b === 'toasts')], MESSAGES);
        for (const c of clashes) wrong.push(`${m.name}, ${width} wide, ${touch ? 'touch' : 'keyboard'}: ${c.a} over ${c.b}, ${c.pixels} pixels from ${c.x}, ${c.y}`);
        if (clashes.length || process.env.HUD_SHOTS) await game.shot(`shots/e2e/hud-${k}-${width}-${touch ? 'touch' : 'keys'}.png`);
      }
    }
    assert.deepEqual(game.errors, [], m.name);
  } finally { await game.close(); }
}
// three pages at a time: each is a game of its own
const left = MOMENTS.map((m, k) => ({ m, k }));
await Promise.all([1, 2, 3].map(async () => { for (let next = left.shift(); next; next = left.shift()) await check(next.m, next.k); }));
assert.equal(wrong.length, 0, `parts of the HUD are drawn over each other:\n  ${wrong.join('\n  ')}`);
console.log(`hud ok (${MOMENTS.length} moments on ${WIDTHS.length} screens, keyboard and touch)`);
