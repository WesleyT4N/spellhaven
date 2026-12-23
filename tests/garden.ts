// The garden: an earth spell makes open grass by the tower into a plot, a seed is sown, water spells water it, a watered crop grows
// a day each morning (and a day more when earth lands on it watered), and a ripe one is harvested. Also the seeds at the store, the use hint and the save.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { hill, TOWER_DOOR } from '../src/game/areas/hill';
import { AREAS } from '../src/game/areas';
import { cornerAt, TILE } from '../src/game/area';
import { countItem } from '../src/game/bag';
import { CROPS, cropOfSeed, cropRow } from '../src/game/data/crops';
import { itemRow } from '../src/game/data/items';
import { RECIPES } from '../src/game/data/recipes';
import { eventsOf } from '../src/game/events';
import { canPlot, cropSprite, GARDEN_AREAS, MAX_PLOTS, plotAt, plotsIn, plotUse, ripeCrop, seedToSow, soilJoins } from '../src/game/garden';
import { toggleBar } from '../src/game/hotbar';
import { loadSave, saveText } from '../src/game/save';
import { stock } from '../src/game/store';
import { useHint } from '../src/game/useHint';
import { newWorld, WORLD_VERSION, type World } from '../src/game/world';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

// ---- the tables hang together
for (const c of CROPS) {
  assert.ok(itemRow(c.seed)?.buy, `${c.id}: the store sells its seed`);
  assert.equal(must(itemRow(c.seed), 'itemRow(c.seed)').hold, 'sow');
  assert.ok(itemRow(c.item), `${c.id} gives a real item`);
  assert.equal(c.sprites.length, c.growDays + 1, `${c.id} has a picture for every day`);
  assert.ok(c.min >= 1 && c.max >= c.min && c.growDays >= 1);
  assert.ok(RECIPES.some(r => r.ingredients.some(i => i.item === c.item)), `${c.id} goes into a potion`);
  assert.equal(cropOfSeed(c.seed), c);
}
assert.ok(stock(newWorld(1)).some(g => g.row.id === 'herb-seed'));

// ---- where a plot can go: open grass on the tower's hill, and nowhere else
assert.deepEqual(GARDEN_AREAS, ['hill']);
for (const a of Object.values(AREAS)) if (a !== hill) for (let ty = 0; ty < a.rows; ty++) for (let tx = 0; tx < a.cols; tx++) assert.ok(!canPlot(a, tx, ty), `${a.id} takes no plots`);
let open = 0;
for (let ty = -1; ty <= hill.rows; ty++) for (let tx = -1; tx <= hill.cols; tx++) {
  if (!canPlot(hill, tx, ty)) continue;
  open++;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) assert.equal(cornerAt(hill, tx + dx, ty + dy), 'grass');
  for (const p of hill.props) assert.ok(Math.floor(p.x / TILE) !== tx || Math.floor(p.y / TILE) !== ty, `nothing stands on ${tx},${ty}`);
}
assert.ok(open >= 40, `plenty of room on the hill (${open} tiles)`);
assert.ok(!canPlot(hill, Math.floor(TOWER_DOOR.x / TILE), Math.floor(TOWER_DOOR.y / TILE)), 'not on the doorstep');
assert.ok(!canPlot(hill, hill.cols - 1, 16), 'not on the path out');

// an open stretch of grass east of the tower, north of the fence
const T1 = { tx: 23, ty: 11 }, T2 = { tx: 24, ty: 11 };
assert.ok(canPlot(hill, T1.tx, T1.ty) && canPlot(hill, T2.tx, T2.ty));
/** Stand just south of the middle of a tile, facing it. */
const at = (t: typeof T1): string => `tp ${t.tx + 0.5} ${t.ty + 1.2}; face n`;
const fresh = (script = ''): World => { const w = newWorld(5); play(w, `area hill; ${script}`); return w; };
const refused = (w: World, script: string): string[] => eventsOf(play(w, script), 'plot-refused').map(e => e.reason);
const RUNE = { fire: 1, water: 2, earth: 3 }; // the script's rune numbers: 1 fire, 2 water, 3 earth, 4 wind
const cast = (rune: number): string => `rune ${rune}; cast; wait 60`;
const plot1 = (w: World) => plotAt(w, 'hill', T1.tx, T1.ty);

{
  // grass: the interact key reaches nothing, water and fire do nothing, and an earth spell makes the tile in front of him a plot
  const w = fresh(at(T1));
  assert.equal(plot1(w), undefined);
  assert.equal(useHint(w), null);
  assert.deepEqual(eventsOf(play(w, 'interact'), 'interact'), []);
  play(w, `${cast(RUNE.water)}; ${cast(RUNE.fire)}`);
  assert.deepEqual(w.garden.plots, {});
  let events = play(w, cast(RUNE.earth));
  assert.ok(eventsOf(events, 'plot-made').some(e => e.tx === T1.tx && e.ty === T1.ty));
  assert.deepEqual(plot1(w), { area: 'hill', ...T1, crop: null, growth: 0, watered: false });
  const made = plotsIn(w, 'hill').length;
  assert.deepEqual(eventsOf(play(w, cast(RUNE.earth)), 'plot-made'), [], 'the same ground is made once');
  assert.equal(plotsIn(w, 'hill').length, made);

  // an empty plot and no seeds
  assert.equal(plotUse(w, must(plot1(w), 'plot1(w)')), 'seeds');
  assert.equal(useHint(w), null);
  assert.deepEqual(refused(w, 'interact'), ['seeds']);

  // sowing takes one seed
  play(w, 'give herb-seed 2');
  assert.equal(useHint(w), 'sow');
  events = play(w, 'interact');
  assert.deepEqual(eventsOf(events, 'sown').map(e => [e.tx, e.ty, e.crop]), [[T1.tx, T1.ty, 'herb']]);
  assert.equal(countItem(w.bag, 'herb-seed'), 1);
  assert.equal(cropSprite(must(plot1(w), 'plot1(w)')), 'plants/herb-sown.png');
  assert.deepEqual(refused(w, 'interact'), ['dry'], 'a sown plot takes no second seed');
  assert.equal(countItem(w.bag, 'herb-seed'), 1);

  // a dry night: nothing grows
  play(w, 'day 1; wait 1');
  assert.equal(must(plot1(w), 'plot1(w)').growth, 0);

  // water it, and it grows a day each morning it was watered
  play(w, `area hill; ${at(T1)}`);
  events = play(w, cast(RUNE.water));
  assert.ok(eventsOf(events, 'plot-watered').some(e => e.tx === T1.tx && e.ty === T1.ty));
  assert.deepEqual(eventsOf(play(w, cast(RUNE.water)), 'plot-watered'), [], 'once a day is enough');
  assert.deepEqual(refused(w, 'interact'), ['growing']);
  play(w, 'day 1; wait 1');
  assert.deepEqual(plot1(w), { area: 'hill', ...T1, crop: 'herb', growth: 1, watered: false });
  assert.equal(cropSprite(must(plot1(w), 'plot1(w)')), 'plants/herb-picked.png');
  assert.ok(!ripeCrop(plot1(w)));
  play(w, `area hill; ${at(T1)}; ${cast(RUNE.water)}; day 1; wait 1; area hill; ${at(T1)}`);
  assert.ok(ripeCrop(plot1(w)));
  assert.equal(cropSprite(must(plot1(w), 'plot1(w)')), 'plants/herb.png');

  // a ripe crop does not grow past ripe, and the save keeps the garden
  play(w, `${cast(RUNE.water)}; day 1; wait 1; area hill; ${at(T1)}`);
  assert.equal(must(plot1(w), 'plot1(w)').growth, must(cropRow('herb'), "cropRow('herb')").growDays);
  const loaded = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(loaded.garden, w.garden);

  // harvest: the herbs go in the pack and the plot is ready for the next seed
  assert.equal(useHint(w), 'harvest');
  const had = countItem(w.bag, 'herb');
  events = play(w, 'interact');
  assert.equal(countItem(w.bag, 'herb'), had, 'the crop pops out onto the ground first');
  play(w, 'wait 90');
  const got = eventsOf(events, 'harvested');
  assert.equal(got.length, 1);
  assert.ok(must(got[0], 'got[0]').count >= must(cropRow('herb'), "cropRow('herb')").min && must(got[0], 'got[0]').count <= must(cropRow('herb'), "cropRow('herb')").max);
  assert.equal(countItem(w.bag, 'herb'), had + must(got[0], 'got[0]').count);
  assert.deepEqual(plot1(w), { area: 'hill', ...T1, crop: null, growth: 0, watered: false });
  assert.equal(cropSprite(must(plot1(w), 'plot1(w)')), '');
  assert.equal(useHint(w), 'sow', 'the plot stays a plot');
}

{
  // the seed in hand is the one sown; with none in hand, the first kind in the table he carries
  const w = fresh(`give herb-seed 1; give shroom-spore 1; ${at(T2)}; ${cast(RUNE.earth)}`);
  assert.equal(must(seedToSow(w), 'seedToSow(w)').id, 'herb');
  assert.ok(toggleBar(w, [], 'shroom-spore'));
  play(w, `hold ${w.bag.bar.indexOf('shroom-spore') + 1}`);
  assert.equal(must(seedToSow(w), 'seedToSow(w)').id, 'shroom');
  assert.deepEqual(eventsOf(play(w, 'interact'), 'sown').map(e => e.crop), ['shroom']);
  assert.equal(countItem(w.bag, 'shroom-spore'), 0);
  assert.equal(countItem(w.bag, 'herb-seed'), 1);
  // the staff comes back to hand once the seeds in it are gone
  assert.equal(w.bag.bar[w.bag.held], 'staff');
}

{
  // earth on a watered, sown plot grows it a day there and then, once a day; on dry soil it does nothing
  // (a Redcap, three days to ripe, so there is room to feed it twice)
  const w = fresh(`give shroom-spore 1; ${at(T1)}; ${cast(RUNE.earth)}; interact`);
  assert.equal(must(plot1(w), 'plot1(w)').crop, 'shroom');
  assert.deepEqual(eventsOf(play(w, cast(RUNE.earth)), 'plot-fed'), [], 'not on dry soil');
  play(w, cast(RUNE.water));
  const events = play(w, cast(RUNE.earth));
  assert.deepEqual(eventsOf(events, 'plot-fed').map(e => [e.tx, e.ty, e.crop, e.growth]), [[T1.tx, T1.ty, 'shroom', 1]]);
  assert.equal(must(plot1(w), 'plot1(w)').growth, 1);
  assert.deepEqual(eventsOf(play(w, cast(RUNE.earth)), 'plot-fed'), [], 'once a day');
  // the morning's growth still comes on top, and the next day it can be fed again, up to ripe and no further
  play(w, `day 1; wait 1; area hill; ${at(T1)}`);
  assert.equal(must(plot1(w), 'plot1(w)').growth, 2);
  play(w, cast(RUNE.water));
  assert.equal(eventsOf(play(w, cast(RUNE.earth)), 'plot-fed').length, 1);
  assert.ok(ripeCrop(plot1(w)), 'ripe a day early');
  play(w, `day 1; wait 1; area hill; ${at(T1)}; ${cast(RUNE.water)}`);
  assert.deepEqual(eventsOf(play(w, cast(RUNE.earth)), 'plot-fed'), [], 'not past ripe');
  assert.equal(must(plot1(w), 'plot1(w)').growth, must(cropRow('shroom'), "cropRow('shroom')").growDays);
}

{
  // a wide spell covers more ground: Overgrowth (earth, earth) makes several plots and Downpour (water, water) waters them all
  const w = fresh(`${at(T1)}; rune ${RUNE.earth}; rune ${RUNE.earth}; cast; wait 80`);
  const made = plotsIn(w, 'hill').length;
  assert.ok(made >= 4, `made ${made}`);
  const events = play(w, `rune ${RUNE.water}; rune ${RUNE.water}; cast; wait 80`);
  assert.equal(eventsOf(events, 'plot-watered').length, made);
}

{
  // nothing is made where it cannot go: on the path, in the town, or past the most the garden holds
  const w = fresh(`tp 24.5 17; face s; ${cast(RUNE.earth)}`);
  for (const p of plotsIn(w, 'hill')) assert.ok(canPlot(hill, p.tx, p.ty));
  play(w, `area town; ${cast(RUNE.earth)}`);
  assert.equal(plotsIn(w, 'town').length, 0);
  const f = fresh();
  let full: string[] = [];
  for (let tx = 21; tx <= 26 && !full.length; tx++) for (const ty of [9, 11, 13]) {
    f.mage.mana = f.mage.maxMana;
    full = [...full, ...refused(f, `tp ${tx + 0.5} ${ty + 1.2}; face n; rune ${RUNE.earth}; rune ${RUNE.earth}; cast; wait 80`)];
  }
  assert.equal(Object.keys(f.garden.plots).length, MAX_PLOTS);
  assert.ok(full.includes('full'));
}

{
  // a save from before the garden is brought up with an empty one
  const w = newWorld(2);
  const old = parseObj(saveText(w)), world = obj(old, 'world');
  old.version = 9; world.version = 9; delete world.garden;
  const loaded = must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))');
  assert.equal(loaded.version, WORLD_VERSION);
  assert.deepEqual(loaded.garden, { plots: {}, day: 1 });
}

{
  // every crop looks like itself from the day it is sown: no picture is shared between two crops
  const seen = new Map<string, string>();
  for (const c of CROPS) for (const s of c.sprites) {
    assert.equal(seen.get(s) ?? c.id, c.id, `${s} is drawn for ${seen.get(s) ?? ''} and ${c.id}`);
    seen.set(s, c.id);
  }
}

{
  // the soil's cell says which sides touch another plot: north 1, east 2, south 4, west 8
  const tiles = new Set(['5,5', '6,5', '7,5', '6,4', '6,6', '9,9']);
  assert.equal(soilJoins(tiles, 6, 5), 15, 'a plot in the middle of a cross joins on every side');
  assert.equal(soilJoins(tiles, 5, 5), 2);
  assert.equal(soilJoins(tiles, 7, 5), 8);
  assert.equal(soilJoins(tiles, 6, 4), 4);
  assert.equal(soilJoins(tiles, 9, 9), 0, 'a plot on its own joins nothing');
}

console.log('garden: ok');
