// The lie of the land (src/game/height.ts) and the hills shaped with it (src/game/areas/shaping.ts): what every raised map
// must keep to, how the height between the grid's points is read, that the face of a ledge is a wall to feet, spades and
// seeds, and that a game saved while the ground was flat is put right.
import assert from 'node:assert/strict';
import { WALKER_FEET } from '../src/game/actors';
import { areaH, areaW, canStand, newArea, patch, standable, terrainAtPx, TERRAINS, TILE, type Area } from '../src/game/area';
import { AREAS, areaOf } from '../src/game/areas';
import { beach } from '../src/game/areas/beach';
import { forest } from '../src/game/areas/forest';
import { hill } from '../src/game/areas/hill';
import { DOORS, town } from '../src/game/areas/town';
import { covered, HIGH_LEVEL } from '../src/game/areas/sea';
import { level, sinkWater, swell, terrace } from '../src/game/areas/shaping';
import { VILLAGERS } from '../src/game/data/villagers';
import { walkLength, wayTo } from '../src/game/defense/field';
import { canPlot, plotKey } from '../src/game/garden';
import { heightAt, pointsAcross, pointsDown, RISE, steepAt, steepIn } from '../src/game/height';
import { LAND } from '../src/game/data/land';
import { WEATHER } from '../src/game/data/skies';
import { landCell, tallMask } from '../src/game/land';
import { loadSave, saveText } from '../src/game/save';
import { builtArea } from '../src/game/here';
import { newGame, newWorld } from '../src/game/world';
import { WILDS } from '../src/features/growing/rules/tables';
import { play } from '../src/dev/script';
import type { Rise } from '../src/engine/hills';
import { StageRise } from '../src/engine/stageRise';
import { must } from '../src/must';
import { ShaderMaterial, type BufferGeometry } from 'three';

// ---- flat ground, and the space between the grid's points
const plain = newArea('plain', 12, 10);
assert.equal(plain.heights, undefined);
assert.ok(heightAt(plain, 50, 50) === 0 && !steepAt(plain, 50, 50) && !steepIn(plain, 0, 0, 99, 99));
const bump = newArea('bump', 12, 10);
swell(bump, 6, 5, 4, 3, 24);
const points = must(bump.heights, 'its heights');
assert.equal(points.length, pointsAcross(bump) * pointsDown(bump));
assert.equal(heightAt(bump, 6 * TILE, 5 * TILE), 24, 'its top');
assert.equal(heightAt(bump, 1 * TILE, 5 * TILE), 0, 'and nothing past its foot');
for (let k = 0; k < points.length; k++) assert.equal(heightAt(bump, (k % pointsAcross(bump)) * RISE, Math.floor(k / pointsAcross(bump)) * RISE), points[k]);
for (let x = 0; x < areaW(bump); x += 3) assert.ok(Math.abs(heightAt(bump, x + 1, 150) - heightAt(bump, x, 150)) < 1, 'no jumps between the points');
assert.equal(heightAt(hill, -500, 40), heightAt(hill, 0, 40), 'beyond the map it goes on as at its edge');
assert.equal(heightAt(hill, 40, 9999), heightAt(hill, 40, areaH(hill)));

// ---- a terrace: a ledge for its rim, but where a ramp makes it a slope
const shelf = newArea('shelf', 20, 12);
terrace(shelf, (_x, y) => 6 - y, 40, [{ x: 16, y: 6, r: 4, run: 4 }]);
assert.ok(steepAt(shelf, 5 * TILE, 6 * TILE) && !steepAt(shelf, 16 * TILE, 6 * TILE));
assert.ok(!canStand(shelf, 5 * TILE, 6 * TILE, WALKER_FEET) && canStand(shelf, 16 * TILE, 6 * TILE, WALKER_FEET));
assert.ok(heightAt(shelf, 5 * TILE, 4 * TILE) === 40 && heightAt(shelf, 5 * TILE, 8 * TILE) === 0);
level(shelf, 5, 6, 1, 1, 12);
assert.equal(heightAt(shelf, 5.5 * TILE, 6.5 * TILE), 12, 'levelled');
patch(shelf, 'water', 4, 1, 9, 5);
sinkWater(shelf);
assert.equal(heightAt(shelf, 6 * TILE, 3 * TILE), 0, 'water lies at 0');
const shore = newArea('shore', 12, 10);
swell(shore, 6, 5, 6, 5, 30);
sinkWater(shore, 1, [5 * 13 + 6]);
assert.equal(heightAt(shore, 6 * TILE, 5 * TILE), 0, 'and so does what is only water at times');

// ---- what every map keeps to
let raised = 0;
for (const area of Object.values(AREAS)) {
  const h = area.heights;
  if (!h) continue;
  raised++;
  const w = pointsAcross(area);
  assert.equal(h.length, w * pointsDown(area), area.id);
  assert.ok(h.every(v => v >= 0 && v <= 160), `${area.id}: heights from 0 up`);
  for (let y = 4; y < areaH(area); y += 4) for (let x = 4; x < areaW(area); x += 4) {
    if (terrainAtPx(area, x, y) === 'water') assert.ok(heightAt(area, x, y) < 0.01, `${area.id}: water at ${x},${y} stands at ${heightAt(area, x, y)}`);
  }
  // the camera looks from the south: ground that climbs toward it faster than this would hide who stands behind it
  h.forEach((v, k) => { const south = h[k + w]; if (south !== undefined) assert.ok(south - v <= RISE * 0.7, `${area.id}: the ground at point ${k % w},${Math.floor(k / w)} hides what is behind it`); });
  // buildings and whatever else stands on a wide foot stand level, and nothing at all stands on a ledge's face
  for (const p of area.props) {
    assert.ok(!steepAt(area, p.x, p.y), `${area.id}: ${p.id} stands on a ledge`);
    const s = p.solid;
    if (!s || s.halfW < 40) continue;
    const corners = [[-s.halfW, -s.up], [s.halfW, -s.up], [-s.halfW, s.down], [s.halfW, s.down]].map(([dx = 0, dy = 0]) => heightAt(area, p.x + dx, p.y + dy));
    assert.ok(Math.max(...corners) - Math.min(...corners) < 1, `${area.id}: ${p.id} stands level (${corners.join(', ')})`);
  }
  for (const s of area.spawns) assert.ok(!steepAt(area, s.x, s.y), `${area.id}: spawn ${s.id}`);
  for (const e of area.exits) assert.ok(!steepAt(area, (e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2), `${area.id}: exit ${e.id}`);
  assert.ok(canStand(area, area.start.x, area.start.y, WALKER_FEET));
  // the quick picture of where feet fit says the same as asking point by point
  const free = standable(area, WALKER_FEET);
  for (let y = 16; y < areaH(area); y += 5) for (let x = 3; x < areaW(area); x += 7) assert.equal(free[y * (areaW(area) + 1) + x] === 1, canStand(area, x, y, WALKER_FEET), `${area.id} at ${x},${y}`);
}
assert.ok(raised >= 4);
// all that a storm's high water covers lies as low as the sea does
const wet: Area = { ...beach, corners: beach.corners.slice() };
for (const k of covered(beach, HIGH_LEVEL + WEATHER.surge)) wet.corners[k] = TERRAINS.indexOf('water');
let under = 0;
for (let y = 4; y < areaH(beach); y += 4) for (let x = 4; x < areaW(beach); x += 4) {
  if (terrainAtPx(wet, x, y) !== 'water') continue;
  under++;
  assert.ok(heightAt(beach, x, y) < 0.01, `beach: the tide at ${x},${y} stands at ${heightAt(beach, x, y)}`);
}
assert.ok(under > 5000);

// ---- the tower's hill: the tower stands high, the pond and the way to the town lie low, and the path is the way up
const high = heightAt(hill, 16 * TILE, 12 * TILE);
assert.ok(high >= 40 && heightAt(hill, 8.6 * TILE, 15.5 * TILE) === 0 && heightAt(hill, 31 * TILE, 16 * TILE) < 8);
let w = newWorld(3);
play(w, 'unwild; area hill; clock 9:00; tp 15 16; walk n 200');
assert.ok(w.mage.y > 14 * TILE && heightAt(hill, w.mage.x, w.mage.y) < 8, 'walking north from the garden he stops at the ledge');
play(w, 'tp 22.5 16.2; walk nw 130; walk w 60');
assert.ok(heightAt(hill, w.mage.x, w.mage.y) > 40, `and by the path he comes up to the tower (${w.mage.x / TILE},${w.mage.y / TILE})`);

// ---- the forest: the path runs along a shelf over the grove, and climbs to the far clearing. The beach: the road comes down a bluff
play(w, 'area forest; calm; tp 17 19; walk n 200');
assert.ok(w.mage.y > 16 * TILE && heightAt(forest, w.mage.x, w.mage.y) < 6, 'the grove lies under a ledge');
play(w, 'tp 12.4 19; walk n 260');
assert.ok(w.mage.y < 14 * TILE && heightAt(forest, w.mage.x, w.mage.y) > 24, 'which the footpath climbs');
assert.ok(heightAt(forest, 33 * TILE, 11 * TILE) > heightAt(forest, 5 * TILE, 11.5 * TILE) + 20);
play(w, 'area beach; clock 7:00; tp 12 8.5; walk n 200');
assert.ok(w.mage.y > 4.5 * TILE, 'the bluff is a wall');
play(w, 'tp 22.3 9; walk n 110');
assert.ok(w.mage.y < 4 * TILE && heightAt(beach, w.mage.x, w.mage.y) > 50, 'but for the road');

// ---- the town: the square stands over the farm, and the ground behind the houses over the square
play(w, 'area town; clock 9:00; tp 11 21; walk n 200');
assert.ok(w.mage.y > 18.4 * TILE && heightAt(town, w.mage.x, w.mage.y) < 4, 'the farm lies under a ledge');
play(w, 'tp 24.2 25; walk n 320');
assert.ok(w.mage.y < 17 * TILE && heightAt(town, w.mage.x, w.mage.y) > 24, 'which the south road climbs to the square');
play(w, 'tp 31.2 21; walk n 200');
assert.ok(w.mage.y < 16 * TILE && heightAt(town, w.mage.x, w.mage.y) > 10, 'and so does the green slope from the pond');
play(w, 'tp 18 8.6; walk n 120');
assert.ok(w.mage.y > 6.5 * TILE, 'there is a ledge behind the houses');
play(w, 'tp 9.5 9; walk n 130');
assert.ok(w.mage.y < 5 * TILE && heightAt(town, w.mage.x, w.mage.y) > 50, 'but for the path to the mountain');
// a villager finds a way round the ledges between any two of their places, and none of it leads over one
const places = [DOORS.inn, ...VILLAGERS.flatMap(v => v.route)];
for (const from of places) for (const to of places) {
  assert.ok(walkLength(w, to, from.x, from.y) < 45 * TILE, `from ${from.x},${from.y} to ${to.x},${to.y}`);
  let at = from;
  for (let next = wayTo(w, to, at.x, at.y); next; at = next, next = wayTo(w, to, at.x, at.y)) {
    for (let k = 0; k <= 1; k += 0.25) assert.ok(!steepAt(town, at.x + (next.x - at.x) * k, at.y + (next.y - at.y) * k), `the way from ${from.x},${from.y} to ${to.x},${to.y} goes over a ledge at ${at.x},${at.y}`);
  }
}
// whatever the town grows to, each building, lamp and flower bed stands level and clear of the ledges
for (const homes of ['hut', '0', 'stone']) for (const level of [1, 7]) {
  const grown = newGame(3);
  play(grown, `area town; calm; ${['inn', 'cottage', 'smithy', 'farmhouse', 'bathhouse', 'waygate'].map(b => `build ${b} ${homes}`).join('; ')}; townlevel ${level}`);
  for (const p of builtArea(grown, 'town').props) {
    const { halfW, up, down } = p.solid ?? { halfW: 6, up: 4, down: 1 }, name = `${p.id} (${p.x / TILE}, ${p.y / TILE}) at level ${level}, homes ${homes}`;
    assert.ok(!steepIn(town, p.x - halfW, p.y - up, p.x + halfW, p.y + down), `${name} stands on a ledge`);
    if (halfW < 40) continue;
    const under = [[-halfW, -up], [halfW, -up], [-halfW, down], [halfW, down]].map(([dx = 0, dy = 0]) => heightAt(town, p.x + dx, p.y + dy));
    assert.ok(Math.max(...under) - Math.min(...under) < 2, `${name} stands level (${under.join(', ')})`);
  }
}

// what a new game adds to the hill (the rubble and weeds, the rune stones round the tower, the plans) stands clear of the ledges too, and so do its patches
for (const p of builtArea(newGame(3), 'hill').props) {
  const r = p.solid?.halfW ?? 6;
  assert.ok(!steepIn(hill, p.x - r, p.y - 4, p.x + r, p.y + 4), `${p.id} stands on a ledge (${p.x / TILE}, ${p.y / TILE})`);
}
for (const row of WILDS) for (const [kind, tx, ty] of row.pieces) assert.ok(!steepAt(hill, tx * TILE, ty * TILE), `${row.id}: ${kind} at ${tx}, ${ty}`);

// nothing is planted or dug on the face of a ledge
for (const a of [hill, forest, town]) {
  const tall = tallMask(a);
  for (let y = LAND.cell / 2; y < areaH(a); y += LAND.cell) for (let x = LAND.cell / 2; x < areaW(a); x += LAND.cell) if (steepAt(a, x, y)) assert.ok(!tall?.[landCell(a, x, y)]);
}
for (let ty = 0; ty < hill.rows; ty++) for (let tx = 0; tx < hill.cols; tx++) if (canPlot(hill, tx, ty)) assert.ok(!steepIn(hill, tx * TILE, ty * TILE, (tx + 1) * TILE, (ty + 1) * TILE));

// ---- a game saved while the hill was flat: he steps off the ledge, and his plots move with what grows in them
w = newWorld(3);
play(w, 'area hill; clock 9:00');
let face = 13 * TILE;
while (!steepAt(hill, 14.5 * TILE, face)) face++;
w.mage.x = 14.5 * TILE;
w.mage.y = face;
const plot = (tx: number, ty: number, growth: number) => ({ area: 'hill', tx, ty, crop: 'herb', growth, watered: true });
for (const [i, tx] of [12, 13, 14].entries()) w.garden.plots[plotKey('hill', tx, 13)] = plot(tx, 13, i);
w.garden.plots[plotKey('hill', 13, 15)] = plot(13, 15, 3);
const back = must(loadSave(saveText(w)), 'the save');
assert.ok(canStand(areaOf('hill'), back.mage.x, back.mage.y, back.mage.feet) && Math.hypot(back.mage.x - w.mage.x, back.mage.y - w.mage.y) < 48, 'he stands beside it');
const plots = Object.entries(back.garden.plots);
assert.deepEqual(plots.map(([, p]) => p.growth).sort(), [0, 1, 2, 3], 'no plot is lost');
for (const [key, p] of plots) assert.ok(key === plotKey('hill', p.tx, p.ty) && canPlot(hill, p.tx, p.ty) && p.watered, key);
assert.ok(back.garden.plots[plotKey('hill', 13, 15)]?.growth === 3, 'one on level ground stays');

// ---- what the stage draws of a hill: every square of the mesh the view touches and few more, however the view has moved,
// each corner of it in the shade the whole map would have there, and into the shadows' picture every square with any shade and no other
for (const a of [hill, town]) {
  const wide = areaW(a), deep = areaH(a), lie = { key: a, w: wide, h: deep, step: RISE, at: (x: number, y: number) => heightAt(a, x, y) };
  const mesh = (): StageRise => { const r = new StageRise([new ShaderMaterial()], new ShaderMaterial()); r.lay(lie, null); return r; };
  const picked = (r: StageRise, mesh: number): number[] => { const g = must(r.meshes[mesh], 'its mesh').geometry, index = must(g.getIndex(), 'its index'); return Array.from({ length: g.drawRange.count }, (_, n) => index.getX(n)); };
  const read = (r: StageRise): { place: (k: number) => [number, number]; drawn: number[]; dark: number[]; shade: (k: number) => number } => {
    const at = must(r.meshes[0], 'its mesh').geometry.getAttribute('position'), shade = must(r.meshes[1], 'its shade').geometry.getAttribute('aShade');
    return { place: k => [at.getX(k), at.getY(k)], drawn: picked(r, 0), dark: picked(r, 1), shade: k => shade.getX(k) };
  };
  const part = mesh(), all = mesh();
  all.show({ x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity });
  assert.equal(all.length, read(all).drawn.length, 'asked for everything, it draws everything');
  let shady = 0;
  // the sun stands still while he walks, moves while he stands, and a cutscene in between sees the whole map
  for (const [n, [x, y, lean]] of ([[0, 0, 0.6], [8, 0, 0.6], [300, 200, 0.6], [300, 200, -0.9], [wide - 640, deep - 384, -0.9], [-60, 150, -0.9], [-60, 150, 1.4]] as const).entries()) {
    if (n === 4) part.show({ x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity });
    part.show({ x0: x, y0: y, x1: x + 640, y1: y + 480 });
    part.sun(lean, 1.5); all.sun(lean, 1.5);
    const got = read(part), whole = read(all), drawn = new Set<string>();
    for (let k = 0; k < got.drawn.length; k += 3) drawn.add(got.drawn.slice(k, k + 3).join());
    let touched = 0;
    for (let k = 0; k < whole.drawn.length; k += 3) {
      const three = whole.drawn.slice(k, k + 3), xs = three.map(c => whole.place(c)[0]), ys = three.map(c => whole.place(c)[1]);
      if (Math.max(...xs) <= x || Math.min(...xs) >= x + 640 || Math.max(...ys) <= y || Math.min(...ys) >= y + 480) continue;
      touched++;
      assert.ok(drawn.has(three.join()), `${a.id}: a square at ${xs[0]},${ys[0]} is seen from ${x},${y} and not drawn`);
    }
    assert.ok(drawn.size < touched * 1.7, `${a.id}: ${drawn.size} drawn for ${touched} in view`);
    for (const k of new Set(got.drawn)) assert.equal(got.shade(k), whole.shade(k), `${a.id}: the shade at ${got.place(k).join()}`);
    const squares: number[] = [];
    for (let k = 0; k < got.drawn.length; k += 6) { const six = got.drawn.slice(k, k + 6); if (six.some(c => got.shade(c) > 0)) squares.push(...six); }
    assert.deepEqual(got.dark, squares, `${a.id}: the squares with any shade`);
    shady += squares.length / got.drawn.length;
  }
  assert.ok(shady > 0 && shady < 7, `${a.id}: some of the ground is in the hills' shade, and some is not`);
}

// every corner of a mesh knows how its ground rises, also where the mesh took it for level without asking
for (const a of [hill, town, forest, beach]) {
  const r = new StageRise([new ShaderMaterial()], new ShaderMaterial());
  r.lay({ key: a, w: areaW(a), h: areaH(a), step: RISE, at: (x, y) => heightAt(a, x, y) }, null);
  const geo = must(r.meshes[0], 'its mesh').geometry, at = geo.getAttribute('position'), rises = geo.getAttribute('aUV'), face = geo.getAttribute('aMisc');
  let level = 0;
  for (let k = 0; k < at.count; k++) {
    const x = at.getX(k), y = at.getY(k), [gx, gy] = r.slope(x, y), where = `${a.id}: the corner at ${x},${y}`;
    assert.ok(Math.abs(at.getZ(k) - heightAt(a, x, y)) < 1e-4 && Math.abs(rises.getX(k) - gx) < 1e-6 && Math.abs(rises.getY(k) - gy) < 1e-6, where);
    const round = [-20, -10, 0, 10, 20].flatMap(dy => [-20, -10, 0, 10, 20].map(dx => heightAt(a, x + dx, y + dy)));
    if (Math.min(...round) === Math.max(...round) && !face.getZ(k)) { level++; assert.equal(face.getW(k), 0, where); }
  }
  assert.ok(level > at.count / 5, `${a.id}: ${level} of its ${at.count} corners are on level ground`);
}

// coming back into an area lays the very mesh it had, in the sun of now; only the last few areas' are kept, and ground with a hole never is
{
  const fresh = (): StageRise => new StageRise([new ShaderMaterial()], new ShaderMaterial()), r = fresh();
  const lie = (a: Area): Rise => ({ key: a, w: areaW(a), h: areaH(a), step: RISE, at: (x, y) => heightAt(a, x, y) });
  const geo = (s: StageRise, n = 0): BufferGeometry => must(s.meshes[n], 'its mesh').geometry, part = { x0: 100, y0: 100, x1: 740, y1: 580 };
  const seen = (s: StageRise, lean: number): unknown[] => { s.show(part); s.sun(lean, 1.5); return [geo(s).drawRange.count, geo(s, 1).drawRange.count, Array.from(must(geo(s, 1).getIndex(), 'its index').array).slice(0, geo(s, 1).drawRange.count)]; };
  r.lay(lie(hill), null);
  const first = geo(r);
  seen(r, 0.62);
  r.lay(lie(town), null);
  assert.notEqual(geo(r), first);
  r.lay(null, null);
  assert.deepEqual([r.length, r.max, r.at(300, 300), geo(r).drawRange.count === first.drawRange.count], [0, 0, 0, false], 'flat ground has no mesh');
  r.lay(lie(hill), null);
  assert.equal(geo(r), first, 'the hill is as it was');
  // (the sun has moved by less than it is looked at for, and yet the shade is this sun's and not the last one's)
  const anew = fresh(); anew.lay(lie(hill), null);
  assert.deepEqual(seen(r, 0.58), seen(anew, 0.58));
  assert.deepEqual(geo(r, 1).getAttribute('aShade').array, geo(anew, 1).getAttribute('aShade').array);
  for (const a of [town, forest, beach, newArea('plain', 12, 10)]) r.lay(lie(a), null);
  r.lay(lie(hill), null);
  assert.notEqual(geo(r), first, 'four areas later it is made again');
  const hole = { x0: 200, y0: 200, x1: 240, y1: 220 }, whole = geo(r);
  r.lay(lie(hill), hole);
  assert.notEqual(geo(r), whole, 'a hole in it makes it another ground');
  r.lay(lie(hill), null);
  assert.equal(geo(r), whole);
}

// ---- a damaged save, with an area there is none of, a hill that has lost who was on it or a tower that has lost its upgrades, still opens without a throw
const whole = saveText(newWorld(1));
for (const hurt of [whole.replace('"forest":{', '"no-forest":{'), whole.replace('"hill":{"actors"', '"hill":{"actor-"'), whole.replace('"upgrades":{"built"', '"upgrades":{"quilt"')]) {
  assert.notEqual(hurt, whole, 'the save is damaged');
  assert.doesNotThrow(() => loadSave(hurt));
}
console.log('height ok');
