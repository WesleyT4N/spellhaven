// The asset lab in a real (headless) browser: it opens by key and by address, lists every asset the build
// ships, draws each kind, applies a tweak live and undoes it, and is absent from the player build. Needs
// `npm run build` first (and `npm run build:prod` for the last check). Uses scripts/drive.ts.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { openGame } from '../scripts/drive';
import { EFFECTS } from '../src/game/fx';
import type { LabHook } from '../src/dev/lab';

const ASSETS = new URL('../assets/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(join(ASSETS, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

const game = await openGame({ seed: 5, outDir: 'shots/e2e' });
// as with game.hook: `fn` runs in the page with the lab's hook, and what comes back is what it returns
const lab = <T>(fn: (l: LabHook) => T): Promise<T> => game.page.evaluate<T>(`(${fn.toString()})(window.spellhavenLab)`);
/** How many different colours the middle of the screen (between the panels) shows, and a hash of them. */
const stage = (): Promise<{ colours: number; hash: number }> => game.page.evaluate(async () => {
  await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const cv = document.getElementById('game'), ctx = cv instanceof HTMLCanvasElement ? cv.getContext('2d') : null;
  if (!ctx) throw new Error('no 2D canvas with the id "game"');
  const px = ctx.getImageData(Math.round(ctx.canvas.width * 0.3), Math.round(ctx.canvas.height * 0.2), Math.round(ctx.canvas.width * 0.3), Math.round(ctx.canvas.height * 0.6)).data;
  const seen = new Set<number>();
  let hash = 0;
  for (let i = 0; i < px.length; i += 4) { const v = ((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0); seen.add(v); hash = (hash * 31 + v) | 0; }
  return { colours: seen.size, hash };
});
try {
  // F2 opens it over the game and shows the two panels
  assert.equal(await lab(l => l.isOpen()), false);
  await game.page.keyboard.press('F2');
  assert.equal(await lab(l => l.isOpen()), true);
  assert.equal(await game.page.locator('.lab').count(), 2);
  await assert.rejects(game.hook(r => r.describe()), 'the play scene is not running under the lab');

  // it lists everything under assets/, with nothing named in its code
  const sprites = await lab(l => l.list('sprites'));
  assert.deepEqual(sprites.filter(k => !k.endsWith('/*')).sort(), walk('').filter(f => f.endsWith('.png')).sort());
  assert.deepEqual((await lab(l => l.list('fx'))).sort(), Object.keys(EFFECTS).sort());
  const clips = await lab(l => l.list('anims'));
  assert.ok(clips.includes('characters/mage/mage.json#walk') && clips.includes('characters/mage/mage.json#idle'));

  // every effect, every clip and every folder of sprites draws something, with no errors
  await lab(l => l.view({ bg: 'dark' }));
  const keys: Array<readonly [string, string]> = [
    ...Object.keys(EFFECTS).map(k => ['fx', k] as const), ...clips.map(k => ['anims', k] as const),
    ...sprites.filter(k => k.endsWith('/*')).map(k => ['sprites', k] as const), ['sprites', 'props/tower.png'],
  ];
  for (const [tab, key] of keys) {
    await game.run(`lab ${tab} ${key}; labstep 9`);
    assert.deepEqual(await lab(l => { const s = l.state(); return [s.tab, s.pick]; }), [tab, key]);
    assert.ok((await stage()).colours > 3, `${tab} ${key} draws`);
  }
  await game.run('lab sounds; shot lab-sounds');
  assert.deepEqual(game.errors, []);

  // a tweak applies at once: at twice the frame rate the same moment shows a later frame
  await game.run('lab fx fireball-shot; labview paused=true t=6 bg=grass');
  const before = await stage();
  await game.run('labset fx/effects.json effects.fireball-shot.fps 28');
  assert.notEqual((await stage()).hash, before.hash, 'the picture changed with the frame rate');
  assert.deepEqual(await lab(l => l.dirty()), { 'fx/effects.json': ['effects.fireball-shot.fps'] });
  // typing into the panel does the same, and the page says the file has unsaved tweaks
  const input = game.page.locator('.lab input[data-path="effects.fireball-shot.anchor.0"]');
  await input.fill('30');
  assert.deepEqual(await lab(l => l.dirty()), { 'fx/effects.json': ['effects.fireball-shot.fps', 'effects.fireball-shot.anchor.0'] });
  assert.ok(await game.page.locator('.lab button', { hasText: 'Save to file' }).isDisabled(), 'a built page cannot write files');
  await game.run('shot lab-tweak');
  // tweaks survive closing and reopening, and the game is back underneath
  await game.page.keyboard.press('F2');
  assert.equal(await game.page.locator('.lab').count(), 0);
  assert.match(await game.hook(r => r.describe()), /^step /);
  await game.run('cast; wait 40');
  await game.page.keyboard.press('F2');
  assert.equal(Object.keys(await lab(l => l.dirty())).length, 1);
  await game.page.locator('.lab button', { hasText: 'Undo tweaks' }).click();
  assert.deepEqual(await lab(l => l.dirty()), {});
  await game.run('labview t=6');
  assert.equal((await stage()).hash, before.hash, 'undoing brings the picture back');

  // the ink outline: sprites are shown inked, as the game draws them; switching it off shows the plain files,
  // and a change to assets/ink.json re-inks them on the spot
  await game.run('lab sprites props/well.png; labview zoom=4 bg=light');
  const inked = (await stage()).hash;
  await game.run('labview ink=false');
  const plain = (await stage()).hash;
  assert.notEqual(plain, inked, 'the outline is drawn on a sprite');
  await game.run('labview ink=true');
  assert.equal((await stage()).hash, inked);
  await game.run('labset ink.json corners true');
  assert.notEqual((await stage()).hash, inked, 'a heavier line when corners are on');
  assert.notEqual((await stage()).hash, plain);
  await game.run('labset ink.json corners false');
  assert.equal((await stage()).hash, inked);
  assert.deepEqual(await lab(l => l.dirty()), {});

  // the test ground: the real game beside the panels, with its own World; a spell button casts through the rune keys
  const under = await (async () => { await game.page.keyboard.press('F2'); const n = await game.hook(r => r.world.step); await game.page.keyboard.press('F2'); return n; })();
  await game.run('lab play; labview paused=false; labstep 3');
  assert.equal(await lab(l => l.world?.step), 3);
  assert.equal(await lab(l => l.world?.areas.town?.actors.length), 4, 'three dummies and a villager');
  await game.run('labcast steam; labstep 60; shot lab-ground');
  assert.ok((await lab(l => l.log())).some(line => line.includes('spell-cast actor=mage spell=steam')), 'the spell went off');
  assert.ok((await stage()).colours > 30, 'the town is drawn between the panels');
  await game.run('labcast fireball; labstep 80');
  assert.ok(await lab(l => l.world?.areas.town?.actors.some(a => a.hp < a.maxHp && a.kind === 'monster')), 'the fireball hurt the dummy he faces');
  // the Hitboxes switch draws the dev boxes over the test ground and lists what the colours mean
  const noBoxes = await game.page.locator('#game').screenshot();
  await game.run('labview boxes=true; labstep 1; shot lab-hitboxes');
  assert.ok(await game.page.locator('.lab', { hasText: 'hurt box: spells land here' }).count() > 0, 'the legend is in the panel');
  assert.ok(!noBoxes.equals(await game.page.locator('#game').screenshot()), 'the boxes are drawn');
  await game.run('labview boxes=false');
  // real keys at quarter speed, on the game's own clock: a quick tap is not lost between two slow steps
  await lab(l => l.view({ speed: 0.25 }));
  await game.hook(r => r.manual(false));
  await game.page.locator('#game').focus();
  await game.page.keyboard.press('KeyO');
  await game.page.waitForFunction(() => window.spellhavenLab.log().some((l: string) => l.includes('rune-pressed rune=earth')), undefined, { timeout: 5000 });
  // the aim lock key takes a dummy as its target
  await game.page.keyboard.press('KeyL');
  await game.page.waitForFunction(() => window.spellhavenLab.log().some((l: string) => l.includes('lock-on target=lab:dummy')), undefined, { timeout: 5000 });
  await game.hook(r => r.manual(true));
  await lab(l => l.view({ speed: 1 }));
  // the game the lab was opened over did not move
  await game.page.keyboard.press('F2');
  assert.equal(await game.hook(r => r.world.step), under);
  await game.page.keyboard.press('F2');
  assert.deepEqual(game.errors, []);

  // the address opens one entry directly
  const file = pathToFileURL(resolve('dist/index.html')).href;
  await game.page.goto('about:blank');
  await game.page.goto(`${file}#lab/anims/${encodeURIComponent('characters/mage/mage.json#cast')}`);
  await game.page.waitForFunction(() => window.spellhavenLab?.isOpen(), undefined, { timeout: 15000 });
  assert.deepEqual(await lab(l => { const s = l.state(); return [s.tab, s.pick]; }), ['anims', 'characters/mage/mage.json#cast']);
  assert.deepEqual(game.errors, [], 'no page errors along the way');
} finally {
  await game.close();
}

// the player build has no lab: no hook, and neither F2 nor #lab does anything
if (existsSync('dist-prod/index.html')) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${pathToFileURL(resolve('dist-prod/index.html')).href}#lab`);
    await page.waitForFunction(() => { const cv = document.getElementById('game'); return cv instanceof HTMLCanvasElement && cv.width > 300; }, undefined, { timeout: 15000 });
    await page.keyboard.press('F2');
    assert.equal(await page.evaluate(() => 'spellhavenLab' in window), false);
    assert.equal(await page.locator('.lab').count(), 0);
  } finally {
    await browser.close();
  }
} else console.log('lab e2e: dist-prod/ is not built, so the player build was not checked');
console.log('lab e2e ok');
