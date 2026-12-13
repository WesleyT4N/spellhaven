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

const ASSETS = new URL('../assets/', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(join(ASSETS, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

const game = await openGame({ seed: 5, outDir: 'shots/e2e' });
const lab = <T>(fn: (l: any) => T): Promise<T> => game.page.evaluate(`(${fn.toString()})(window.runesteadLab)`) as Promise<T>;
/** How many different colours the middle of the screen (between the panels) shows, and a hash of them. */
const stage = (): Promise<{ colours: number; hash: number }> => game.page.evaluate(async () => {
  await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const cv = document.getElementById('game') as HTMLCanvasElement;
  const px = cv.getContext('2d')!.getImageData(Math.round(cv.width * 0.3), Math.round(cv.height * 0.2), Math.round(cv.width * 0.3), Math.round(cv.height * 0.6)).data;
  const seen = new Set<number>();
  let hash = 0;
  for (let i = 0; i < px.length; i += 4) { const v = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; seen.add(v); hash = (hash * 31 + v) | 0; }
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
  const sprites = await lab(l => l.list('sprites') as string[]);
  assert.deepEqual(sprites.filter(k => !k.endsWith('/*')).sort(), walk('').filter(f => f.endsWith('.png')).sort());
  assert.deepEqual((await lab(l => l.list('fx') as string[])).sort(), Object.keys(EFFECTS).sort());
  const clips = await lab(l => l.list('anims') as string[]);
  assert.ok(clips.includes('characters/mage/mage.json#walk') && clips.includes('characters/mage/mage.json#idle'));

  // every effect, every clip and every folder of sprites draws something, with no errors
  await lab(l => l.view({ bg: 'dark' }));
  const keys: Array<[string, string]> = [
    ...Object.keys(EFFECTS).map(k => ['fx', k] as [string, string]), ...clips.map(k => ['anims', k] as [string, string]),
    ...sprites.filter(k => k.endsWith('/*')).map(k => ['sprites', k] as [string, string]), ['sprites', 'props/tower.png'],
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

  // the address opens one entry directly
  const file = pathToFileURL(resolve('dist/index.html')).href;
  await game.page.goto('about:blank');
  await game.page.goto(`${file}#lab/anims/${encodeURIComponent('characters/mage/mage.json#cast')}`);
  await game.page.waitForFunction(() => (window as any).runesteadLab?.isOpen(), undefined, { timeout: 15000 });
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
    await page.waitForFunction(() => { const cv = document.getElementById('game') as HTMLCanvasElement | null; return !!cv && cv.width > 300; }, undefined, { timeout: 15000 });
    await page.keyboard.press('F2');
    assert.equal(await page.evaluate(() => 'runesteadLab' in window), false);
    assert.equal(await page.locator('.lab').count(), 0);
  } finally {
    await browser.close();
  }
} else console.log('lab e2e: dist-prod/ is not built, so the player build was not checked');
console.log('lab e2e ok');
