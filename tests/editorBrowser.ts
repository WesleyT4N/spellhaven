// The script editor page in a real (headless) browser, with a stand-in for its shared store: every entry of the
// script gets a picture of the game that draws without an error, typing in a line changes the picture, a click on
// the picture goes on as a player would, and stages off screen stop drawing. Needs `npm run build:editor` first.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import raw from '../script/script.json';
import { editorDocs } from '../src/dev/scriptSync';
import { must } from '../src/must';

const file = resolve('dist-editor/index.html');
if (!existsSync(file)) throw new Error(`${file} is missing: run "npm run build:editor" first`);
const docs = Object.fromEntries(editorDocs(raw).map(d => [d.id, d.data]));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  // a warning counts: a picture that fails says so with one. (The browser's own remark on this test reading the canvas back does not.)
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('willReadFrequently')) errors.push(m.text()); });
  // the store the page asks its viewer for: it hands over every doc once, and takes writes. (Written as text: a
  // function handed over by tsx would carry helpers the page does not have.)
  await page.addInitScript(`(() => {
    const held = ${JSON.stringify(docs)};
    window.writes = [];
    window.claude = { use: name => Promise.resolve(name !== 'db' ? null : {
      collection: () => ({ limit: () => ({ onSnapshot: next => {
        const changes = Object.keys(held).map(id => ({ type: 'added', doc: { id, exists: true, data: () => held[id], metadata: { fromCache: false } } }));
        setTimeout(() => next({ docChanges: () => changes, metadata: { fromCache: false } }), 20);
        return () => undefined;
      } }) }),
      doc: path => ({ update: data => { window.writes.push([path, data]); return Promise.resolve(); } }),
    }) };
  })()`);
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(n => 'spellhavenPreview' in window && document.querySelectorAll('.entry').length === n, Object.keys(docs).length, { timeout: 15000 });

  const groups = await page.locator('.group').count();
  assert.ok(groups > 20, 'the script is laid out in its groups');
  assert.equal(await page.locator('.stage canvas').count(), groups, 'every group has a stage');

  /** The stage of an entry's group, and how many colours and which its picture shows. */
  const stageOf = (id: string): ReturnType<typeof page.locator> => page.locator(`[id="e-${id}"]`).locator('xpath=ancestor::section[contains(@class,"group")]').locator('.stage');
  const picture = async (id: string): Promise<{ colours: number; hash: number }> => {
    // a stage wakes when it scrolls into sight, a moment after it does
    const canvas = stageOf(id).locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    for (let tries = 0; tries < 100 && await canvas.evaluate((cv: HTMLCanvasElement) => cv.width === 0); tries++) await page.waitForTimeout(20);
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    return canvas.evaluate((cv: HTMLCanvasElement) => {
      const ctx = cv.getContext('2d');
      if (!ctx) throw new Error('the picture has no 2D canvas');
      const px = ctx.getImageData(0, 0, cv.width, cv.height).data, seen = new Set<number>();
      let hash = 0;
      for (let i = 0; i < px.length; i += 4) { const v = ((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0); seen.add(v); hash = (hash * 31 + v) | 0; }
      return { colours: seen.size, hash };
    });
  };

  // every entry can be put on its stage, and something is drawn for it. All of an entry's steps run inside the page
  // in one call: with a few hundred entries, a round trip to the browser for each step was most of this test's time.
  // (Written as text, like the store above, so tsx adds no helpers the page does not have.)
  const showEntry = `async id => {
    const frame = () => new Promise(r => requestAnimationFrame(() => r()));
    const card = document.getElementById('e-' + id);
    card.querySelector('.see').click();
    const stage = card.closest('section.group').querySelector('.stage');
    const wait = stage.querySelector('.stage-wait'), canvas = stage.querySelector('canvas');
    const shown = wait !== null && wait.getClientRects().length > 0 && getComputedStyle(wait).visibility !== 'hidden';
    // a stage wakes when it scrolls into sight, a moment after it does; a screen that fades in from black takes a moment to show
    canvas.scrollIntoView({ block: 'nearest' });
    for (let tries = 0; tries < 100 && canvas.width === 0; tries++) await new Promise(r => setTimeout(r, 20));
    // two frames before the first look, so the canvas shows the entry just put on stage; one between later looks
    await frame();
    let colours = 0;
    for (let tries = 0; tries < 80 && colours <= 3; tries++) {
      await frame();
      const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, seen = new Set();
      for (let i = 0; i < px.length && seen.size <= 3; i += 4) seen.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      colours = seen.size;
    }
    return { onStage: card.classList.contains('on-stage'), waitShown: shown, colours };
  }`;
  for (const id of Object.keys(docs)) {
    const got = await page.evaluate<{ onStage: boolean; waitShown: boolean; colours: number }>(`(${showEntry})(${JSON.stringify(id)})`);
    assert.equal(got.onStage, true, `${id} is on its stage`);
    assert.equal(got.waitShown, false, `${id} has a picture`);
    assert.ok(got.colours > 3, `${id}'s picture is drawn`);
  }

  // typing in a line shows on the picture at once, and is saved
  const hello = page.locator('[id="e-villager.maren.hello"] textarea').first();
  await hello.focus();
  const before = await picture('villager.maren.hello');
  await hello.fill('A line that was never in the script.');
  const after = await picture('villager.maren.hello');
  assert.notEqual(after.hash, before.hash, 'the picture follows the typing');
  await page.waitForFunction(() => (window.writes?.length ?? 0) > 0, undefined, { timeout: 5000 });

  // a click on the picture goes on: the naming screen takes a name and the toast follows
  await page.locator('[id="e-screen.name.title"] .see').click();
  const naming = await picture('screen.name.title');
  const canvas = stageOf('screen.name.title').locator('canvas');
  const box = must(await canvas.boundingBox(), 'the picture on the page');
  // the Confirm button sits at (245..395, 238..266) of the game's 640 by 384 screen
  await page.mouse.click(box.x + 320 / 640 * box.width, box.y + 252 / 384 * box.height);
  await page.waitForTimeout(1200);
  assert.notEqual((await picture('screen.name.title')).hash, naming.hash, 'the naming screen closed on its button');

  // stages far off screen are asleep: they hold no picture
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const widths = await page.locator('.stage canvas').evaluateAll((all: HTMLCanvasElement[]) => all.map(c => c.width));
  assert.ok((widths[0] ?? 0) > 300, 'the stage in sight is drawn');
  assert.ok(widths.filter(w => w === 0).length >= groups - 4, 'the stages out of sight have given their pictures back');

  assert.deepEqual(errors, [], 'the page reported no errors');
  console.log('editor e2e ok');
} finally {
  await browser.close();
}
