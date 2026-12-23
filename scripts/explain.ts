// The explainer videos of the shareable architecture doc: one minute a section, filmed from the real game.
//
//   npm run build
//   npm run explain                              every section, and which videos may be out of date
//   npm run explain -- loop-world-step           film one: films/loop-world-step.mp4, .vtt (captions) and .jpg (poster)
//   npm run explain -- loop-world-step --stills 1,4.5 --scene 3    only look: those seconds of a scene (counted from 1) as pictures
//   npm run explain -- loop-world-step --say     the narration's lines, and which need recording again
//   npm run explain -- loop-world-step --seen    its pages were read again and the video still holds: note it, film nothing
//
// A section's scenes are in scripts/explain/sections/, its recorded narration's words in scripts/explain/voice/. The
// recordings themselves (<section>-<line>.mp3) are not in the repo: --voice <folder>, or the project's shared folder.
// See docs/architecture/explainers.md.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { isList, isRecord, isStrings } from '../src/guards';
import { must } from '../src/must';
import { openGame, type Game } from './drive';
import { takeScreens } from './explain/screens';
import type { Section, VoiceLine } from './explain/section';

const FPS = 30, W = 1280, H = 720, PAGES = 'docs/architecture', FILMED = 'scripts/explain/filmed.json';
const args = process.argv.slice(2), option = (name: string): string | undefined => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1]; };
const OUT = option('out') ?? 'films', voiceDir = option('voice') ?? '/mnt/project-files/explainers/voice';

const json = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const isSection = (v: unknown): v is Section => isRecord(v) && typeof v.id === 'string' && isStrings(v.pages) && Array.isArray(v.scenes);
const isLine = (v: unknown): v is VoiceLine => isRecord(v) && typeof v.text === 'string' && typeof v.secs === 'number' && Array.isArray(v.words);

/** Files read as text, `?raw`, as Vite does. */
const raw = { name: 'raw', setup(b: import('esbuild').PluginBuild): void {
  b.onResolve({ filter: /\?raw$/ }, a => ({ path: join(a.resolveDir, a.path.replace('?raw', '')), namespace: 'raw' }));
  b.onLoad({ filter: /.*/, namespace: 'raw' }, a => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' }));
} };
const bundle = async (entry: string, format: 'iife' | 'esm'): Promise<string> =>
  must((await build({ entryPoints: [entry], bundle: true, write: false, format, target: 'es2022', plugins: [raw], loader: { '.ttf': 'dataurl' }, logLevel: 'error' })).outputFiles[0], 'the bundle').text;

/** The sections' plain facts, read out of the bundle the page gets (their files import game code as text, which only the bundler reads). */
async function sections(): Promise<readonly Section[]> {
  const code = await bundle('scripts/explain/sections/index.ts', 'esm');
  const mod: unknown = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  if (!isRecord(mod) || !isList(mod.SECTIONS) || !mod.SECTIONS.every(isSection)) throw new Error('scripts/explain/sections/index.ts has no list of sections');
  return mod.SECTIONS;
}
function voiceOf(id: string): VoiceLine[] {
  const path = `scripts/explain/voice/${id}.json`;
  if (!existsSync(path)) return [];
  const v = json(path);
  if (!isRecord(v) || !isList(v.lines) || !v.lines.every(isLine)) throw new Error(`${path} is not a recording's words`);
  return v.lines;
}
/** What the pages a section explains say now, as a short print each. */
const prints = (s: Section): Record<string, string> => Object.fromEntries(s.pages.map(p => [p, createHash('sha256').update(readFileSync(join(PAGES, p))).digest('hex').slice(0, 12)]));
const filmed = ((): Record<string, Record<string, string>> => {
  const v = existsSync(FILMED) ? json(FILMED) : {}, out: Record<string, Record<string, string>> = {};
  if (isRecord(v)) for (const [id, pages] of Object.entries(v)) if (isRecord(pages)) out[id] = Object.fromEntries(Object.entries(pages).map(([p, h]) => [p, String(h)]));
  return out;
})();
const changed = (s: Section): string[] => Object.entries(prints(s)).filter(([p, h]) => filmed[s.id]?.[p] !== h).map(([p]) => p);
function note(s: Section): void { filmed[s.id] = prints(s); writeFileSync(FILMED, `${JSON.stringify(filmed, null, 2)}\n`); }

const run = (cmd: string, a: string[]): Promise<void> => new Promise((done, fail) => {
  const p = spawn(cmd, a, { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d: Buffer) => { err += d.toString(); });
  p.on('close', code => { if (code === 0) done(); else fail(new Error(`${cmd}: ${err.slice(-1500)}`)); });
});

interface Take { frames: number; sounds: Array<{ t: number; path: string }> }
/** Play one scene in a browser of its own; `stills` keeps only those seconds of it. */
async function shoot(s: Section, i: number, line: VoiceLine, code: string, dir: string, stills?: number[]): Promise<Take> {
  const screens = await takeScreens(must(s.scenes[i], 'a scene').screens ?? {}), g: Game = await openGame({ width: W, height: H });
  try {
    await g.page.addScriptTag({ content: code });
    const only = stills?.map(t => Math.round(t * FPS)) ?? null;
    const frames = await g.page.evaluate(([id, n, l, o, p]) => window.filming.open(id, n, l, o, p), [s.id, i, line, only, screens] as const);
    for (const f of only?.filter(n => n < frames) ?? Array.from({ length: frames }, (_, n) => n)) {
      const jpeg = await g.page.evaluate(n => window.filming.frame(n), f);
      writeFileSync(stills ? `${OUT}/${s.id}-${i + 1}-${(f / FPS).toFixed(1)}.jpg` : `${dir}/${i}-${String(f).padStart(4, '0')}.jpg`, Buffer.from(jpeg, 'base64'));
    }
    if (g.errors.length) throw new Error(g.errors.join('\n'));
    return { frames, sounds: await g.page.evaluate(() => window.filming.sounds()) };
  } finally { await g.close(); }
}
/** Do the jobs a few at a time: each is a browser drawing 3D without a graphics card. */
async function few<T>(jobs: Array<() => Promise<T>>, at: number): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: at }, async () => { for (let i = next++; i < jobs.length; i = next++) out[i] = await must(jobs[i], 'a job')(); }));
  return out;
}

const stamp = (t: number): string => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`;
/** The captions: each line cut at its stops, each piece shown while it is said. */
function captions(s: Section, lines: VoiceLine[], starts: number[]): string {
  const cues: string[] = [];
  s.scenes.forEach((sc, i) => {
    const said = must(lines[i], 'a line').words, t0 = must(starts[i], 'a start'), words = sc.say.split(' ');
    if (said.length !== words.length) throw new Error(`line ${i + 1} of ${s.id} has ${words.length} words, its recording ${said.length}`);
    let from = 0;
    words.forEach((w, n) => {
      const piece = words.slice(from, n + 1).join(' ');
      // cut at a sentence's end, or at a comma or colon well inside a long one
      const rest = words.slice(n + 1).join(' ').split(/[.:]/)[0] ?? '', cut = w.endsWith('.') ? piece.length >= 20 : /[:,]$/.test(w) && piece.length >= 28 && rest.length >= 20;
      if (n < words.length - 1 && !cut) return;
      const shown = (sc.written ?? []).reduce((text, [a, b]) => text.replace(a, b), piece);
      cues.push(`${stamp(t0 + must(said[from], 'a word').start)} --> ${stamp(t0 + Math.min(must(said[n], 'a word').end + 0.1, said[n + 1]?.start ?? Infinity))}\n${shown}`);
      from = n + 1;
    });
  });
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/** How loud each sound file is played in the game (assets/audio/sounds.json). */
function volumes(): Map<string, number> {
  const table = json('assets/audio/sounds.json'), out = new Map<string, number>();
  if (isRecord(table)) for (const row of Object.values(table)) if (isRecord(row) && typeof row.file === 'string') out.set(row.file, typeof row.volume === 'number' ? row.volume : 1);
  return out;
}

/** The page the videos are published on (films/index.html): every section filmed so far, each a part the doc shows by its id. */
function videosPage(sections: readonly Section[]): string {
  const parts = sections.map(s => `<h2>${s.title}</h2>
<div class="film" id="${s.id}"><video controls playsinline preload="none" poster="${s.id}.jpg" width="${W}" height="${H}" aria-label="${s.title}"><source src="${s.id}.mp4" type="video/mp4"><track kind="captions" srclang="en" label="English" src="${s.id}.vtt"></video></div>`);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Spellhaven: explainer videos</title>
<meta name="claude:search" content="One-minute videos, filmed from the real game, that explain each section of the Spellhaven architecture doc.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root { color-scheme: light dark; --ground: #f6efe2; --ink: #2a2230; }
@media (prefers-color-scheme: dark) { :root { --ground: #1d1a2b; --ink: #fff6e6; } }
:root[data-theme="light"] { --ground: #f6efe2; --ink: #2a2230; }
:root[data-theme="dark"] { --ground: #1d1a2b; --ink: #fff6e6; }
body { margin: 0; background: var(--ground); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
main { max-width: 960px; margin: 0 auto; padding: 24px 16px 48px; }
h1 { font-size: 26px; margin: 0 0 8px; } h2 { font-size: 19px; margin: 32px 0 10px; }
.film video { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; background: #1d1a2b; border-radius: 6px; }
</style>
</head>
<body>
<main>
<h1>Spellhaven: explainer videos</h1>
${parts.join('\n')}
</main>
</body>
</html>
`;
}

async function film(s: Section, lines: VoiceLine[]): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'film-')), code = await bundle('scripts/explain/page.ts', 'iife');
  try {
    const takes = await few(s.scenes.map((_, i) => () => shoot(s, i, must(lines[i], 'a line'), code, dir)), 3);
    const starts: number[] = [];
    let at = 0;
    for (const t of takes) { starts.push(at); at += t.frames / FPS; }
    writeFileSync(`${dir}/list`, takes.flatMap((t, i) => Array.from({ length: t.frames }, (_, f) => `file '${dir}/${i}-${String(f).padStart(4, '0')}.jpg'\nduration ${1 / FPS}`)).join('\n'));
    // the sound: the narrator, the game's own sounds under them, and the town's music under it all
    const vol = volumes(), inputs: string[] = [], mix: string[] = [];
    const add = (path: string, filter: string): void => { const n = inputs.length / 2 + 1; inputs.push('-i', path); mix.push(`[${n}:a]aformat=channel_layouts=stereo:sample_rates=44100,${filter}[a${n}]`); };
    lines.forEach((_, i) => { add(`${voiceDir}/${s.id}-${i + 1}.mp3`, `volume=1.5,adelay=${Math.round(must(starts[i], 'a start') * 1000)}:all=1`); });
    takes.forEach((t, i) => { for (const c of t.sounds) add(`assets/${c.path}`, `volume=${((vol.get(c.path) ?? 0.5) * 0.4).toFixed(3)},adelay=${Math.round((must(starts[i], 'a start') + c.t) * 1000)}:all=1`); });
    add('assets/audio/music/town-day.mp3', `volume=0.1,afade=t=in:d=1,afade=t=out:st=${(at - 1.5).toFixed(2)}:d=1.5`);
    const all = mix.map((_, i) => `[a${i + 1}]`).join('');
    await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', `${dir}/list`, ...inputs, '-filter_complex', `${mix.join(';')};${all}amix=inputs=${mix.length}:normalize=0:duration=longest,loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
      '-map', '0:v', '-map', '[a]', '-t', at.toFixed(3), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-maxrate', '1300k', '-bufsize', '2600k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-movflags', '+faststart', `${OUT}/${s.id}.mp4`]);
    await run('ffmpeg', ['-y', '-ss', '1', '-i', `${OUT}/${s.id}.mp4`, '-frames:v', '1', '-q:v', '3', `${OUT}/${s.id}.jpg`]);
    writeFileSync(`${OUT}/${s.id}.vtt`, captions(s, lines, starts));
    console.log(`${OUT}/${s.id}.mp4: ${at.toFixed(1)} s, scenes at ${starts.map(t => t.toFixed(1)).join(', ')}, ${takes.reduce((n, t) => n + t.sounds.length, 0)} game sounds`);
  } finally { rmSync(dir, { recursive: true }); }
}

const all = await sections(), id = args.find((a, i) => !a.startsWith('--') && !['voice', 'out', 'stills', 'scene'].includes((args[i - 1] ?? '').slice(2)));
if (id === undefined) {
  for (const s of all) {
    const pages = changed(s);
    console.log(`${s.id}  "${s.title}"  ${filmed[s.id] ? pages.length ? `MAY BE OUT OF DATE: ${pages.join(', ')} changed since it was filmed` : 'up to date' : 'not filmed yet'}`);
  }
} else {
  const s = must(all.find(x => x.id === id), `a section called ${id}`), lines = voiceOf(id);
  const stale = s.scenes.flatMap((sc, i) => (lines[i]?.text === sc.say ? [] : [i]));
  if (args.includes('--say')) s.scenes.forEach((sc, i) => { console.log(`${stale.includes(i) ? 'RECORD' : 'ok    '} ${s.id}-${i + 1}.mp3  ${sc.say}`); });
  else if (args.includes('--seen')) note(s);
  else if (stale.length) throw new Error(`lines ${stale.map(i => i + 1).join(', ')} of ${id} were never recorded, or were changed since: see --say`);
  else {
    mkdirSync(OUT, { recursive: true });
    const stills = option('stills')?.split(',').map(Number), only = option('scene');
    if (stills) {
      const code = await bundle('scripts/explain/page.ts', 'iife');
      await few(s.scenes.flatMap((_, i) => (only === undefined || only.split(',').includes(String(i + 1)) ? [() => shoot(s, i, must(lines[i], 'a line'), code, '', stills)] : [])), 3);
    } else {
      await film(s, lines);
      note(s);
      writeFileSync(`${OUT}/index.html`, videosPage(all.filter(x => filmed[x.id])));
    }
  }
}
