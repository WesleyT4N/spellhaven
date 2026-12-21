// Makes the character styles that are being tried (art-src/forge/styles/): run with `npx tsx scripts/styles.ts`, or with
// the names of some styles or people for only those. Each style is a pack of its own, packs/<style>/figures/<name>.glb,
// worn over packs/smooth, which has everyone the style leaves out.
import { mkdirSync, writeFileSync } from 'node:fs';
import { ANIME } from '../art-src/forge/styles/anime';
import { BEASTS } from '../art-src/forge/styles/beasts';
import { LEAN } from '../art-src/forge/styles/lean';
import { PEGS } from '../art-src/forge/styles/pegs';
import { DOT, SIMPLE, WEE } from '../art-src/forge/styles/simple';
import { STORY } from '../art-src/forge/styles/story';
import { writeFigure } from '../src/engine/figureFile';

/** As coarse a skin, and as thinned out, as scripts/forge.ts makes the people of packs/smooth. */
const SKIN = 1.5, OFF = 0.14;
const STYLES = { story: STORY, lean: LEAN, pegs: PEGS, beasts: BEASTS, anime: ANIME, simple: SIMPLE, dots: DOT, tiny: WEE }, only = process.argv.slice(2);
/** Is `name` asked for? Yes as well when none of its kind, `all`, is. */
const wanted = (name: string, all: readonly string[]): boolean => only.includes(name) || !all.some(n => only.includes(n));

for (const [style, cast] of Object.entries(STYLES)) {
  if (!wanted(style, Object.keys(STYLES))) continue;
  const people = cast.map(make => make());
  for (const s of people) {
    if (!wanted(s.name, people.map(p => p.name))) continue;
    const f = s.smooth(SKIN, OFF), b = writeFigure(f);
    mkdirSync(`packs/${style}/figures`, { recursive: true });
    writeFileSync(`packs/${style}/figures/${s.name}.glb`, b);
    console.log(`${style}/${s.name}: ${f.index.length / 3} faces, ${Math.round(b.length / 1024)} KB, ${f.bones.length} bones`);
  }
}
