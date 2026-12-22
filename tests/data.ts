// The content tables agree with each other and with the assets, so a bad row fails here and not in play.
import assert from 'node:assert/strict';
import { CROPS } from '../src/game/data/crops';
import { PLOT_SPRITES } from '../src/scenes/gardenView';
import { existsSync, readFileSync } from 'node:fs';
import { areaOf, AREAS } from '../src/game/areas';
import type { Prop } from '../src/game/area';
import { must } from '../src/must';
import { ITEMS } from '../src/game/data/items';
import { MONSTERS, type MonsterRow } from '../src/game/data/monsters';
import { PLANTS } from '../src/game/data/plants';
import { RECIPES } from '../src/game/data/recipes';
import { ALL_REQUESTS, REQUESTS, type Goal } from '../src/game/data/requests';
import { RUNES } from '../src/game/data/runes';
import { MAX_RUNES, spellFor, SPELLS } from '../src/game/data/spells';
import { VILLAGERS } from '../src/game/data/villagers';
import { WARDS } from '../src/game/data/wards';
import { ELEMENTS, TAGS, type Effect } from '../src/game/effects';
import type { Reward } from '../src/game/progress';
import { list, num, parseObj, str } from './helpers/json';

const unique = (name: string, rows: Array<{ id: string }>): void => assert.equal(new Set(rows.map(r => r.id)).size, rows.length, `${name} ids are unique`);
const asset = (path: string): void => assert.ok(existsSync(new URL(`../assets/${path}`, import.meta.url)), `assets/${path} exists`);
const item = (id: string): void => assert.ok(ITEMS.some(i => i.id === id), `item "${id}" is in the item table`);
const effects = (list: Effect[]): void => {
  for (const e of list) {
    assert.ok(TAGS.includes(e.tag), `tag "${e.tag}"`);
    assert.ok((e.damage ?? 0) >= 0 && (e.heal ?? 0) >= 0 && (e.push ?? 0) >= 0);
  }
};
const reward = (r: Reward): void => { for (const i of r.items ?? []) item(i.item); };

unique('rune', RUNES); unique('spell', SPELLS); unique('item', ITEMS); unique('monster', MONSTERS); unique('plant', PLANTS);
unique('villager', VILLAGERS); unique('request', REQUESTS); unique('recipe', RECIPES); unique('ward', WARDS);

for (const r of RUNES) {
  assert.ok(TAGS.includes(r.tag)); asset(`ui/kit/${r.icon}_20.png`); asset(`ui/kit/${r.icon}_30.png`);
  assert.ok(r.unlockXp === undefined || (r.unlock && r.unlockXp > 0), `${r.id}: an XP unlock needs a flag to grant`);
}
assert.ok(RUNES.length <= 4, 'there are four rune keys');

const combos = new Set<string>();
for (const s of SPELLS) {
  assert.ok(s.runes.length >= 1 && s.runes.length <= MAX_RUNES, `${s.id} uses one or two runes`);
  assert.equal(spellFor([...s.runes].reverse()), s, `${s.id} is found by its runes in either order`);
  assert.ok(s.name && s.about && s.hint, `${s.id} has its grimoire lines`);
  for (const r of s.runes) assert.ok(RUNES.some(x => x.id === r), `${s.id}: rune "${r}"`);
  const combo = [...s.runes].sort().join('+');
  assert.ok(!combos.has(combo), `${s.id}: another spell already uses ${combo}`);
  combos.add(combo);
  assert.ok(s.mana >= 0 && s.castSteps > 0);
  effects(s.effects);
  if (s.shape.kind === 'bolt') assert.ok(s.shape.speed > 0 && s.shape.range > 0, `${s.id}: a shot needs a speed and a range`);
}

// every rune makes a spell on its own, so no key is ever dead
for (const r of RUNES) assert.ok(spellFor([r.id]), `${r.id} alone is a spell`);

for (const i of ITEMS) { asset(`ui/kit/${i.icon}.png`); assert.ok(i.sell >= 0 && (i.buy === null || i.buy >= i.sell), `${i.id}: the store never pays more than it charges`); effects(i.use ?? []); assert.ok(i.about.length > 0, `${i.id} says what it is`); }
for (const p of PLANTS) { item(p.item); asset(p.sprite); asset(p.picked); assert.ok(Number.isInteger(p.min) && Number.isInteger(p.max) && p.min >= 1 && p.max >= p.min && p.regrowDays >= 1, `${p.id}: gives something and grows back`); }
for (const m of MONSTERS) {
  asset(m.sprite); assert.ok(m.hp > 0 && m.speed > 0 && m.damage >= 0);
  assert.ok(TAGS.includes(m.tag) && m.notice > m.range && m.range > 0 && m.radius > 0 && m.windup > 0 && m.strike > 0 && m.recover > 0 && m.shove >= 0, `${m.id}: its numbers make sense`);
  for (const d of m.drops) { item(d.item); assert.ok(d.chance >= 0 && d.chance <= 1 && (d.count ?? 1) >= 1); }
  // what it is weak to and what it resists are elements, and never the same one
  if (m.weak === null) assert.ok(m.own && !m.resists.length, `${m.id}: only a foe of its feature's own has no weak element`);
  else assert.ok(ELEMENTS.includes(m.weak) && m.resists.length > 0 && m.resists.every(t => ELEMENTS.includes(t) && t !== m.weak), `${m.id}: weak to one element, resists others`);
  assert.equal(new Set(m.resists).size, m.resists.length);
  if (m.behavior === 'mender') assert.ok((m.mends ?? 0) > 0 && m.damage === 0, `${m.id} mends and hurts nobody`);
  if (m.siege !== undefined) assert.ok(m.siege > 1);
  const boss = m.boss;
  if (boss) {
    assert.ok(boss.moves.length >= 2 && boss.order.length > 0 && boss.order.every(i => boss.moves[i] !== undefined), `${m.id}: its order names its moves`);
    assert.deepEqual([...new Set(boss.order)].sort(), boss.moves.map((_, i) => i), `${m.id} uses every move`);
    assert.ok(boss.body.halfW > 20 && boss.body.halfW > boss.feet.halfW, `${m.id} is bigger than a monster`);
    for (const v of boss.moves) {
      assert.ok(TAGS.includes(v.tag) && m.notice > v.range && v.range > 0 && v.windup > 0 && v.strike > 0 && v.recover > 0 && v.damage >= 0, `${m.id}'s ${v.move}`);
      assert.equal(v.behavior === 'caller', v.calls !== undefined);
      if (v.calls) assert.ok(MONSTERS.some(o => o.id === v.calls?.monster && !o.boss) && v.calls.count > 0 && v.calls.most >= v.calls.count && v.calls.total >= v.calls.count);
      else assert.ok(v.radius > 0);
    }
  }
}
assert.deepEqual(MONSTERS.filter(m => m.boss).map(m => m.id), ['mage-queen', 'briar-mother', 'slag-golem'], 'the two bosses of the raids, and the queen');
// every action has its own strip of frames: each monster's six, and the mage's, are there and as long as their sheet says
const ACTIONS = ['idle', 'walk', 'windup', 'attack', 'hurt', 'death'];
function strips(json: string, clips: string[], rows: number): void {
  asset(json);
  const sheet = parseObj(readFileSync(new URL(`../assets/${json}`, import.meta.url), 'utf8')), cellSize = num(sheet, 'cell');
  for (const name of clips) {
    const frames = num(sheet, `${name}.frames`), file = str(sheet, `${name}.sheet`);
    assert.ok(frames > 0 && num(sheet, `${name}.fps`) > 0, `${json}: a ${name} clip`);
    asset(file);
    const png = readFileSync(new URL(`../assets/${file}`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [frames * cellSize, rows * cellSize], `${file} is ${frames} frames by ${rows} rows`);
  }
  assert.equal(list(sheet, 'rows').length, rows);
}
// a boss has a wind-up and an attack for each of its moves in place of the one pair
const clipsOf = (m: MonsterRow): string[] => m.boss ? ['idle', 'walk', 'hurt', 'death', ...m.boss.moves.flatMap(v => [`${v.move}-windup`, `${v.move}-attack`])] : ACTIONS;
for (const m of MONSTERS) strips(`monsters/${m.id}/${m.id}.json`, clipsOf(m), 1);
assert.equal(new Set(MONSTERS.flatMap(m => clipsOf(m).map(a => `monsters/${m.id}/${a}.png`))).size, MONSTERS.reduce((n, m) => n + clipsOf(m).length, 0));
// a flier has a clip for walking with wet wings
for (const m of MONSTERS) if (m.flies) strips(`monsters/${m.id}/${m.id}.json`, ['soaked'], 1);
strips('characters/mage/mage.json', ['walk', 'carryWalk', 'levitateWalk', 'cast', 'channel', 'wallCast', 'castWalk', 'castStrafe', 'guardStep', 'dodge', 'knockout'], 8);
// a PNG's width and height are in its header
const pngSize = (path: string): number[] => { const b = readFileSync(new URL(`../assets/${path}`, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
assert.deepEqual(pngSize('characters/mage/carry-idle.png'), [8 * 48, 48], 'the carry pose has a frame per direction');
assert.deepEqual(pngSize('characters/mage/levitate-idle.png'), [8 * 48, 48], 'the levitate pose has a frame per direction');
for (const v of VILLAGERS) {
  // 8 facings of 48px in a row, and 8 rows of 6 walk frames in 64px cells (assets/villagers/villagers.json)
  assert.deepEqual(pngSize(`${v.sprite}/idle.png`), [8 * 48, 48], `${v.id}: idle sheet`);
  assert.deepEqual(pngSize(`${v.sprite}/walk.png`), [6 * 64, 8 * 64], `${v.id}: walk sheet`);
}
for (const v of VILLAGERS) { assert.ok(v.hp > 0 && AREAS[v.area], `${v.id} lives in an area that exists`); }
for (const c of CROPS) { item(c.seed); item(c.item); c.sprites.forEach(asset); }
Object.values(PLOT_SPRITES).forEach(asset);
for (const area of Object.values(AREAS)) {
  for (const s of area.spawns) if (s.monster) assert.ok(MONSTERS.some(m => m.id === s.monster), `spawn ${s.id}: monster "${s.monster}"`);
  for (const p of area.props) {
    if (p.sprite) asset(p.sprite);
    if (p.plant) assert.ok(PLANTS.some(r => r.id === p.plant), `${area.id}: ${p.id} grows "${p.plant}"`);
    // (an `edge-` prop is an unseen piece of wall: solid, with nothing to draw)
    else assert.ok(p.sprite || p.stages?.some(Boolean) || (p.id.startsWith('edge-') && p.solid), `${area.id}: ${p.id} has a sprite`);
    for (const s of p.stages ?? []) if (s) asset(s); // every other look a request gives it is a real file
  }
}

const goal = (g: Goal): void => {
  if (g.kind === 'tag') assert.ok(TAGS.includes(g.tag));
  else if (g.kind === 'items') { item(g.item); assert.ok(g.count > 0); }
  else if (g.kind === 'defeat') assert.ok(g.count > 0); // what can be defeated is checked in tests/requests.ts
  else if (g.kind === 'push') assert.ok(g.dist > 0);
  else if (g.kind === 'deed') assert.ok(g.deed);
  else if (g.kind === 'stage') assert.ok(g.stage >= 0);
  else if (g.kind === 'quench') assert.ok(g.props.length > 0);
  else if (g.kind === 'tide') assert.ok(g.prop);
  else { assert.ok(g.of.length > 0); g.of.forEach(goal); }
};
for (const r of REQUESTS) { assert.ok(VILLAGERS.some(v => v.id === r.from)); assert.ok(r.day >= 1 && r.openDays >= 1); goal(r.goal); reward(r.reward); }
// the props a goal reads by state or stage, and those a request sets alight, are props of its area that catch fire
// (or, for a stage, any prop of it)
for (const r of ALL_REQUESTS) {
  const props = areaOf(r.area).props, named = (id: string): Prop => must(props.find(p => p.id === id), `${r.id}: prop ${id} in ${r.area}`);
  const walk = (g: Goal): void => {
    if (g.kind === 'stage') named(g.prop);
    else if (g.kind === 'tide') assert.ok(areaOf(r.area).sea, `${r.id}: ${named(g.prop).id} is on an area with a tide`);
    else if (g.kind === 'quench') for (const id of g.props) assert.ok(named(id).catches, `${r.id}: ${id} catches fire`);
    else if (g.kind === 'any' || g.kind === 'all') g.of.forEach(walk);
  };
  walk(r.goal);
  for (const id of r.lights ?? []) assert.ok(named(id).catches, `${r.id}: ${id} catches fire`);
}
for (const r of RECIPES) { item(r.makes); r.ingredients.forEach(i => item(i.item)); assert.ok(r.brewMinutes > 0); }
for (const wd of WARDS) { effects(wd.effects); wd.cost.forEach(c => item(c.item)); asset(`ui/kit/${wd.icon}.png`); assert.ok(wd.kind === 'barrier' ? (wd.hp ?? 0) > 0 : wd.charges > 0, `${wd.id}: it fires, or it stands`); }

console.log('data ok');

// the mage has one clip per action, and every clip's sheet is on disk with a row per direction
{
  const mage = parseObj(readFileSync(new URL('../assets/characters/mage/mage.json', import.meta.url), 'utf8'));
  assert.equal(list(mage, 'rows').length, 8);
  for (const clip of ['walk', 'carryWalk', 'levitateWalk', 'dodge', 'cast', 'channel', 'wallCast', 'castWalk', 'castStrafe', 'guardStep']) {
    assert.ok(num(mage, `${clip}.frames`) > 0 && num(mage, `${clip}.fps`) > 0, clip);
    asset(str(mage, `${clip}.sheet`));
  }
}
