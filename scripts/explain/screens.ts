// The pictures of an explainer video that are not the game itself: the asset lab, the script editor and picture files,
// those of the build among them. The film script takes them just before a scene is filmed, so they are as new as the game is.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser, Page } from 'playwright';
import raw from '../../script/script.json';
import { must } from '../../src/must';
import { openGame, type Game } from '../drive';
import { editorStore } from '../editorStore';
import type { Screen } from './section';

const SIZE = { width: 1280, height: 720 }, EDITOR = 'dist-editor/index.html';

const picture = async (page: Page): Promise<string> => `data:image/jpeg;base64,${(await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64')}`;

/** `on`: the entry is open already, so it only goes on from where it is. */
async function lab(g: Game, s: Extract<Screen, { page: 'lab' }>, on: boolean): Promise<string> {
  await g.page.evaluate(([tab, entry, view, steps, on]) => {
    if (!on) { window.spellhavenLab.open(tab, entry); if (view) window.spellhavenLab.view(view); }
    window.spellhavenLab.step(steps);
    window.spellhaven.redraw();
  }, [s.tab, s.entry, s.view, s.steps ?? 1, on] as const);
  await g.page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  return picture(g.page);
}

async function editor(browser: Browser): Promise<Page> {
  if (!existsSync(EDITOR)) throw new Error(`${EDITOR} is missing: run "npm run build:editor" first`);
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
  await page.addInitScript(editorStore(raw));
  await page.goto(pathToFileURL(resolve(EDITOR)).href);
  await page.waitForFunction(() => 'spellhavenPreview' in window && document.querySelectorAll('.entry').length > 0);
  return page;
}
async function entry(page: Page, s: Extract<Screen, { page: 'editor' }>): Promise<string> {
  const line = page.locator(`[id="e-${s.entry}"] textarea`).first();
  await line.scrollIntoViewIfNeeded();
  await line.click();
  if (s.typed !== undefined) await line.fill(s.typed);
  // the picture of the game beside it wakes a moment after it comes into sight
  await page.waitForTimeout(500);
  return picture(page);
}

function file(path: string): string {
  const folder = dirname(path), [from = '', to = ''] = basename(path).split('*');
  const name = must(readdirSync(folder).find(f => f === from || (path.includes('*') && f.startsWith(from) && f.endsWith(to))), `the picture ${path}`);
  return `data:image/${extname(name).slice(1)};base64,${readFileSync(join(folder, name)).toString('base64')}`;
}

/** Take them in order, each page opened once. */
export async function takeScreens(screens: Readonly<Record<string, Screen>>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  let game: Game | null = null, page: Page | null = null, open = '';
  try {
    for (const [name, s] of Object.entries(screens)) {
      if (s.page === 'file') { out[name] = file(s.path); continue; }
      game ??= await openGame(SIZE);
      if (s.page === 'lab') { const key = `${s.tab} ${s.entry ?? ''}`; out[name] = await lab(game, s, key === open); open = key; }
      else { page ??= await editor(game.browser); out[name] = await entry(page, s); }
    }
  } finally { await game?.close(); }
  return out;
}
