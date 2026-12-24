// Moving the tower room's furniture: where a piece may stand, what the rest of the game sees once it has moved,
// the floating spell that lifts, turns and sets a piece down, and the save.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { ARRANGE_USE, ROOM } from '../src/game/areas/room';
import { tower } from '../src/game/areas/tower';
import { WORKBENCH, WORKSHOP } from '../src/game/areas/workshop';
import { eventsOf, type GameEvent } from '../src/game/events';
import { GRID, floating, furniture, groundOf, liftablePiece, placeRefusal, roomFault, settle, turnsOf } from '../src/game/furniture';
import { areaIn, roomAsBuilt } from '../src/game/here';
import { loadSave, saveText } from '../src/game/save';
import { endDay, nearBed } from '../src/game/time';
import { nearUse } from '../src/game/reach';
import { useHint } from '../src/game/useHint';
import { newWorld, type World } from '../src/game/world';
import { areaHere } from '../src/game/here';
import { soundsForEvents, SOUNDS } from '../src/scenes/sound';
import { mainButtonUse, USE_NAME } from '../src/scenes/touch';
import { benchSprite } from '../src/scenes/towerView';
import { readFileSync } from 'node:fs';
import { must } from '../src/must';
import { tries } from './helpers/depth';
import { obj, parseObj } from './helpers/json';

const pngSize = (path: string): number[] => { const b = readFileSync(new URL(`../assets/${path}`, import.meta.url)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
/** A game whose tower is one floor, the home, with the bench in it. */
const fresh = (script = 'area tower'): World => { const w = newWorld(3); play(w, `floors 1; ${script}`); return w; };
/** A piece's square of floor has its top-left corner on the room's grid, or the piece is flush against the right or the bottom wall. */
export function assertOnGrid(w: World, id: string): void {
  const p = must(areaIn(w, 'tower').props.find(q => q.id === id), "areaIn(w, 'tower').props.find(q => q.id === id)"), g = groundOf(p);
  assert.ok((p.x - g.halfW - ROOM.x0) % GRID === 0 || p.x + g.halfW === ROOM.x1, `${id} is on the grid's lines across (${p.x})`);
  assert.ok((p.y - g.up - ROOM.y0) % GRID === 0 || p.y + g.down === ROOM.y1, `${id} is on the grid's lines down (${p.y})`);
}
/** The piece in the air, read through a call so an earlier check does not narrow it. */
const heldProp = (w: World): string | undefined => w.tower.held?.prop;
const at = (w: World, id: string): { x: number; y: number } => { const p = must(areaHere(w).props.find(q => q.id === id), 'areaHere(w).props.find(q => q.id === id)'); return { x: p.x, y: p.y }; };

/** The four pixels beside one. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** Everything the room must still be, however the furniture stands: every piece on the floor and on no other, the mage on free ground, and the door, the bed and the bench within his reach. */
export function assertRoom(w: World): void {
  const area = areaIn(w, 'tower'), m = w.mage;
  const solid = area.props.filter(p => p.solid && !p.id.startsWith('edge-'));
  for (const p of furniture(w)) {
    const g = groundOf(p);
    assert.ok(p.x - g.halfW >= ROOM.x0 && p.x + g.halfW <= ROOM.x1 && p.y - g.up >= ROOM.y0 && p.y + g.down <= ROOM.y1, `${p.id} is on the floor`);
    if (p.solid) for (const q of solid) {
      if (q.id === p.id) continue;
      const apart = Math.abs(p.x - q.x) >= g.halfW + must(q.solid, 'q.solid').halfW || p.y + g.down <= q.y - must(q.solid, 'q.solid').up || p.y - g.up >= q.y + must(q.solid, 'q.solid').down;
      assert.ok(apart, `${p.id} stands clear of ${q.id}`);
    }
  }
  if (m.area !== 'tower') return;
  assert.ok(canStand(area, m.x, m.y, m.feet), 'the mage is on free ground');
  const need = area.props.filter(p => p.use === 'bed' || p.use === 'bench'), found = new Set<string>();
  let out = false;
  // pixel by pixel, as the rule does: a gap just as wide as he is counts
  const W = 320, seen = new Uint8Array(W * W), start = Math.round(m.y) * W + Math.round(m.x), queue = [start];
  seen[start] = 1;
  for (let k = queue.pop(); k !== undefined; k = queue.pop()) {
    const p = { x: k % W, y: Math.floor(k / W) };
    if (!out && area.exits.some(e => p.x >= e.x0 - 8 && p.x <= e.x1 + 8 && p.y >= e.y0 - 8)) out = true;
    for (const q of need) {
      const s = q.solid;
      if (s && !found.has(q.id) && Math.hypot(Math.max(q.x - s.halfW - p.x, 0, p.x - q.x - s.halfW), Math.max(q.y - s.up - p.y, 0, p.y - q.y - s.down)) <= 36) found.add(q.id);
    }
    for (const [dx, dy] of AROUND) {
      const x = p.x + dx, y = p.y + dy, n = y * W + x;
      if (x < 0 || y < 0 || x >= W || y >= W || seen[n]) continue;
      seen[n] = 1; // looked at once, free or not
      if (canStand(area, x, y, m.feet)) queue.push(n);
    }
  }
  assert.ok(out, 'he can walk to the door');
  assert.deepEqual([...found].sort(), need.map(p => p.id).sort(), 'the bed and the bench are within reach');
}

// ---- which pieces move
{
  const w = fresh();
  assert.deepEqual(furniture(w).map(p => p.id).sort(), ['armchair', 'bed', 'bench', 'plant', 'rug', 'shelf', 'tea-table']);
  for (const id of ['room', 'fireplace', 'mat', 'edge-top']) assert.ok(!must(tower.props.find(p => p.id === id), 'tower.props.find(p => p.id === id)').movable, `${id} stays where it is`);
  // every piece can stand where the room first has it, so it can always be put back
  for (const p of furniture(w)) assert.equal(placeRefusal(w, p.id, { x: p.x, y: p.y }), null, `${p.id} fits its own spot`);
  // an untouched room is the one its upgrades have made
  assert.equal(areaIn(w, 'tower'), roomAsBuilt(w));
  // (the town too, once nothing of the first days' lessons stands in it)
  play(w, 'day 9; wait 1');
  assert.equal(areaIn(w, 'town'), areaOf('town'));
}

// ---- a move: onto the grid, seen by everything that asks the World for the room
{
  const w = fresh();
  const ev = play(w, 'move armchair 101 203');
  // the grid starts in the room's corner and the chair's square of floor (34 wide, 10 deep) has its corner on it
  assert.deepEqual(eventsOf(ev, 'furniture-moved'), [{ type: 'furniture-moved', prop: 'armchair', x: 97, y: 202, face: 's' }]);
  assert.deepEqual(at(w, 'armchair'), { x: 97, y: 202 });
  assertOnGrid(w, 'armchair');
  // the room is a whole number of squares wide, so a piece against the left wall and one against the right are both on it
  assert.equal((ROOM.x1 - ROOM.x0) % GRID, 0);
  assert.deepEqual(settle(w, 'plant', 0, 150).x - groundOf(must(furniture(w).find(p => p.id === 'plant'), "furniture(w).find(p => p.id === 'plant')")).halfW, ROOM.x0);
  assert.deepEqual(soundsForEvents(ev), ['furniture-set']);
  // the fixed area is untouched, and the floor it stood on is free while its new spot is not
  assert.deepEqual([must(tower.props.find(p => p.id === 'armchair'), "tower.props.find(p => p.id === 'armchair')").x, must(tower.props.find(p => p.id === 'armchair'), "tower.props.find(p => p.id === 'armchair')").y], [198, 126]);
  assert.ok(canStand(areaHere(w), 198, 122, w.mage.feet) && !canStand(areaHere(w), 97, 198, w.mage.feet));
  assert.ok(!canStand(areaOf('tower'), 198, 122, w.mage.feet));
  // the bed and the bench are found where they stand now
  play(w, 'tp 4.4 5.9; move bed 176 208');
  assert.ok(nearBed(w) && nearUse(w, 'bed'));
  play(w, 'tp 7 8');
  assert.ok(!nearBed(w), 'nothing is left where the bed was');
  // a save keeps the layout, and a save from before furniture moved gets an empty one
  const back = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(back.tower.layout, w.tower.layout);
  assert.deepEqual(at(back, 'bed'), at(w, 'bed'));
  const old = parseObj(saveText(w));
  delete obj(old, 'world.tower').layout;
  assert.deepEqual(must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))').tower.layout, {});
  // putting everything back
  assert.deepEqual(eventsOf(play(w, 'tidy'), 'furniture-tidied').length, 1);
  assert.deepEqual(w.tower.layout, {});
  assert.deepEqual(at(w, 'bed'), { x: 232, y: 222 });
}

// ---- where a piece may not stand
{
  const w = fresh();
  assert.deepEqual(refusals(play(w, 'move fireplace 100 200')), ['move:unknown']);
  assert.deepEqual(refusals(play(w, 'move nothing 100 200')), ['move:unknown']);
  // on another piece, on the fireplace, on the mage
  assert.deepEqual(refusals(play(w, 'move armchair 232 222')), ['move:spot']);
  assert.deepEqual(refusals(play(w, 'move plant 144 70')), ['move:spot']);
  assert.deepEqual(refusals(play(w, `move plant ${w.mage.x} ${w.mage.y + 4}`)), ['move:spot']);
  // across the doorway, which would shut him in
  assert.deepEqual(refusals(play(w, 'move bed 144 264')), ['move:way']);
  assert.deepEqual(w.tower.layout, {}, 'a refused move changes nothing');
  // pushed at a wall it stops against it, wholly on the floor
  play(w, 'move shelf 400 400');
  const shelf = must(areaHere(w).props.find(p => p.id === 'shelf'), "areaHere(w).props.find(p => p.id === 'shelf')"), g = groundOf(shelf);
  assert.deepEqual([shelf.x + g.halfW, shelf.y + g.down], [ROOM.x1, ROOM.y1]);
  // the rug lies flat: it may go under furniture, and furniture and the mage may stand on it, but not under the fireplace
  assert.deepEqual(refusals(play(w, 'move rug 112 180; move armchair 112 208; move plant 113 200')), ['move:spot']);
  assert.deepEqual(at(w, 'armchair'), { x: 113, y: 202 });
  assert.deepEqual(refusals(play(w, 'move rug 144 64')), ['move:spot']);
  // only from inside the room
  const out = newWorld(3);
  assert.deepEqual(refusals(play(out, 'move armchair 96 208; tidy')), ['move:far', 'tidy:far']);
  // tidying is refused while he stands where a piece belongs
  const t = fresh('area tower; move armchair 96 208; tp 6.19 3.85');
  assert.deepEqual(refusals(play(t, 'tidy')), ['tidy:spot']);
}

// ---- whatever is moved, in any order, the room stays a room he can use
{
  const w = fresh();
  let n = 12345;
  const rnd = (max: number): number => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n % max; };
  const ids = furniture(w).map(p => p.id);
  let moved = 0, shut = 0, was = JSON.stringify(w.tower.layout);
  const moves = tries(600);
  for (let i = 0; i < moves; i++) {
    const ev = play(w, `move ${ids[rnd(ids.length)]} ${ROOM.x0 + rnd(ROOM.x1 - ROOM.x0)} ${ROOM.y0 + rnd(ROOM.y1 - ROOM.y0)}`);
    moved += eventsOf(ev, 'furniture-moved').length;
    shut += refusals(ev).filter(r => r === 'move:way').length;
    // a refused move leaves the room just as it was, and that room has been looked over
    if (eventsOf(ev, 'furniture-moved').length) assertRoom(w); else assert.equal(JSON.stringify(w.tower.layout), was, 'a refused move changes nothing');
    was = JSON.stringify(w.tower.layout);
  }
  assert.ok(moved > moves / 6 && shut > 0, `${moved} moves landed and ${shut} were refused for shutting something off`);
}

// ---- lifting: interact lifts a piece that does nothing else, the aim-lock key lifts any piece; the bed and the bench keep their own use
{
  const w = fresh('area tower; tp 6.19 4.45; face n');
  assert.equal(liftablePiece(w)?.id, 'armchair');
  assert.equal(useHint(w), 'arrange');
  assert.equal(USE_NAME.arrange, 'Lift');
  const ev = play(w, 'interact');
  assert.deepEqual(eventsOf(ev, 'interact').map(e => e.use), [ARRANGE_USE]);
  assert.deepEqual(eventsOf(ev, 'furniture-lifted').map(e => e.prop), ['armchair']);
  assert.deepEqual(soundsForEvents(ev), ['interact', 'furniture-lift']);
  assert.deepEqual(w.tower.held, { prop: 'armchair', face: 's' });
  // in the air it is not in the room: nothing stands where it stood, and nothing is moved yet
  assert.ok(!areaHere(w).props.some(p => p.id === 'armchair'));
  assert.ok(canStand(areaHere(w), 198, 122, w.mage.feet));
  assert.deepEqual(w.tower.layout, {});
  assert.equal(roomFault(w), null);
  // the key now sets it down, on the touch screen too, and nothing else can be lifted meanwhile
  assert.equal(useHint(w), 'setdown');
  assert.equal(mainButtonUse(w), 'setdown');
  assert.equal(liftablePiece(w), null);
  // it hangs ahead of him: its square of floor is past his feet the way he faces, on the grid
  const m = w.mage, up = must(floating(w), 'floating(w)'), g = groundOf(up);
  assert.ok(up.y + g.down <= m.y - m.feet.halfD && Math.abs(up.x - m.x) <= GRID, 'ahead of him, to the north');
  assert.equal((up.x - g.halfW - ROOM.x0) % GRID, 0);
  // he only walks while it floats: cast and aim lock turn it, runes and quick items do nothing
  const turned = play(w, 'rune 1; cast; lock');
  assert.deepEqual(eventsOf(turned, 'furniture-turned').map(e => e.face), ['e', 'n']);
  assert.deepEqual(soundsForEvents(turned), [], 'turning is silent');
  assert.ok(!turned.some(e => e.type === 'cast-start' || e.type === 'spell-cast'), 'no spell is cast');
  assert.equal(w.spells.combo.length, 0);
  assert.equal(w.mage.state, 'idle');
  // dodge sends it back where it stood, as it was
  const back = play(w, 'dodge');
  assert.deepEqual(eventsOf(back, 'furniture-returned').map(e => e.prop), ['armchair']);
  assert.deepEqual(soundsForEvents(back), ['furniture-set']);
  assert.equal(w.tower.held, null);
  assert.deepEqual(at(w, 'armchair'), { x: 198, y: 126 });
  assert.equal(must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')").face ?? 's', 's');
  assert.equal(w.mage.state, 'idle', 'he did not dodge');

  // the bed answers interact itself (sleep); the aim-lock key lifts it
  play(w, 'tp 6.3 5.9; face e');
  assert.equal(useHint(w), 'bed');
  assert.equal(liftablePiece(w)?.id, 'bed');
  assert.equal(eventsOf(play(w, 'interact'), 'furniture-lifted').length, 0);
  assert.deepEqual(eventsOf(play(w, 'lock'), 'furniture-lifted').map(e => e.prop), ['bed']);
  assert.ok(!nearBed(w), 'no bed to sleep in while it floats');
  assert.equal(must(tower.props.find(p => p.id === 'bed'), "tower.props.find(p => p.id === 'bed')").use, 'bed');
  assert.equal(must(tower.props.find(p => p.id === 'bench'), "tower.props.find(p => p.id === 'bench')").use, 'bench');
  for (const name of ['furniture-lift', 'furniture-set'] as const) assert.ok(SOUNDS[name], `${name} has a sound`);
  // nothing is lifted from outside the room
  const out = newWorld(3);
  assert.equal(liftablePiece(out), null);
  play(out, 'lock');
  assert.equal(out.tower.held, null);
}

// ---- walking it over and setting it down
{
  const w = fresh('area tower; tp 6.19 4.45; face n; interact');
  // it follows him: where it would land moves with him and with the way he faces
  const first = must(floating(w), 'floating(w)');
  play(w, 'tp 3.5 6.5; face s');
  const up = must(floating(w), 'floating(w)'), g = groundOf(up), m = w.mage;
  assert.ok(up.x !== first.x && up.y - g.up >= m.y + m.feet.halfD, 'now ahead of him, to the south');
  play(w, 'walk w 6');
  assert.ok(must(floating(w), 'floating(w)').x <= up.x, 'it moved with him');
  const want = must(floating(w), 'floating(w)');
  assert.equal(placeRefusal(w, 'armchair', { x: want.x, y: want.y }), null);
  const ev = play(w, 'interact');
  assert.deepEqual(eventsOf(ev, 'furniture-moved'), [{ type: 'furniture-moved', prop: 'armchair', x: want.x, y: want.y, face: 's' }]);
  assert.deepEqual(eventsOf(ev, 'interact'), [], 'the key did nothing else');
  assert.deepEqual(soundsForEvents(ev), ['furniture-set']);
  assert.equal(w.tower.held, null);
  assert.deepEqual(at(w, 'armchair'), { x: want.x, y: want.y });
  assertOnGrid(w, 'armchair');
  assertRoom(w);
  // turned in the air, it is set down turned
  play(w, 'interact');
  assert.equal(heldProp(w), 'armchair', 'lifted again from where it now stands');
  play(w, 'cast; tp 5 4.5; face w; interact');
  assert.equal(w.tower.held, null);
  assert.equal(must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')").sprite, 'props/armchair-e.png');
  assert.equal(must(w.tower.layout.armchair, 'w.tower.layout.armchair').face, 'e');
  assertOnGrid(w, 'armchair');
  assertRoom(w);
  // against a wall it stops flush: facing the left wall from close by
  play(w, 'tp 5.6 4.5; face w; interact');
  assert.equal(heldProp(w), 'armchair', 'lifted from beside it');
  play(w, 'tp 2.4 6.5; face w; interact');
  const chair = must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')");
  assert.equal(chair.x - groundOf(chair).halfW, ROOM.x0, 'flush against the left wall');
}

// ---- where it cannot be set down it stays in the air
{
  // the bed across the doorway would shut him in
  const w = fresh('area tower; tp 6.3 5.9; face e; lock; tp 4.5 6.2; face s');
  assert.equal(w.tower.held?.prop, 'bed');
  const up = must(floating(w), 'floating(w)');
  assert.equal(placeRefusal(w, 'bed', { x: up.x, y: up.y }), 'way');
  const ev = play(w, 'interact');
  assert.deepEqual(refusals(ev), ['move:way']);
  assert.deepEqual(soundsForEvents(ev), ['refuse']);
  assert.equal(w.tower.held?.prop, 'bed', 'still in the air');
  assert.deepEqual(w.tower.layout, {});
  // onto the fireplace
  play(w, 'dodge; tp 6.19 4.45; face n; interact; tp 4.5 2.7; face n');
  assert.equal(w.tower.held?.prop, 'armchair');
  assert.deepEqual(refusals(play(w, 'interact')), ['move:spot']);
  // it cannot go back while he stands where it stood
  play(w, 'tp 6.19 3.85');
  assert.deepEqual(refusals(play(w, 'dodge')), ['move:spot']);
  assert.equal(w.tower.held?.prop, 'armchair');
  // the unmended bench floats and turns like any other piece
  const b = fresh('area tower; tp 1.94 5; face n; lock');
  assert.equal(b.tower.held?.prop, 'bench');
  assert.deepEqual(refusals(play(b, 'cast')), []);
  assert.equal(b.tower.held?.face, 'e');
  // the `move` act waits for the piece in the air
  assert.deepEqual(refusals(play(b, 'move plant 120 200')), ['move:busy']);
}

// ---- whatever ends the spell, the piece goes back: leaving the room, the night, putting all back. A save keeps it in the air
{
  const w = fresh('area tower; tp 6.19 4.45; face n; interact');
  const back = must(loadSave(saveText(w)), 'loadSave(saveText(w))');
  assert.deepEqual(back.tower.held, { prop: 'armchair', face: 's' });
  assert.deepEqual(floating(back), floating(w));
  // a save from before the spell has nothing in the air
  const old = parseObj(saveText(w));
  delete obj(old, 'world.tower').held;
  assert.equal(must(loadSave(JSON.stringify(old)), 'loadSave(JSON.stringify(old))').tower.held, null);
  play(w, 'tp 4.5 8.2; walk s 80');
  assert.notEqual(w.mage.area, 'tower');
  play(w, 'wait 1');
  assert.equal(w.tower.held, null);
  const inRoom: World = { ...w, mage: { ...w.mage, area: 'tower' } };
  assert.deepEqual(at(inRoom, 'armchair'), { x: 198, y: 126 });
  const n = fresh('area tower; tp 6.19 4.45; face n; interact');
  endDay(n, [], 'passed-out');
  assert.equal(n.tower.held, null);
  assert.equal(roomFault(n), null);
  const t = fresh('area tower; tp 6.19 4.45; face n; interact; tp 4.5 6; tidy');
  assert.equal(t.tower.held, null);
  assert.deepEqual(at(t, 'armchair'), { x: 198, y: 126 });
}

// ---- turning: a piece takes its other look and the ground that look blocks, and keeps it through a save
{
  const w = fresh();
  const ev = play(w, 'move armchair 112 208 e');
  assert.deepEqual(eventsOf(ev, 'furniture-moved').map(e => e.face), ['e']);
  const chair = must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')");
  assert.equal(chair.sprite, 'props/armchair-e.png');
  assert.deepEqual(chair.solid, { halfW: 13, up: 14, down: 0 });
  assert.deepEqual(w.tower.layout.armchair, { x: 109, y: 206, face: 'e' });
  assert.equal(must(areaHere(must(loadSave(saveText(w)), 'loadSave(saveText(w))')).props.find(p => p.id === 'armchair'), 'areaHere(loadSave(saveText(w))).props.find(p => p.id === ...').sprite, 'props/armchair-e.png');
  // moved again without a facing, it stays turned; turned south it is the room's own picture again
  play(w, 'move armchair 112 192');
  assert.equal(must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')").face, 'e');
  play(w, 'move armchair 112 192 s');
  assert.equal(must(areaHere(w).props.find(p => p.id === 'armchair'), "areaHere(w).props.find(p => p.id === 'armchair')").sprite, 'props/armchair.png');
  assert.deepEqual(refusals(play(w, 'move armchair 112 192 up')), ['move:unknown']);
  // the bench turns mended or not: unmended it shows its broken picture for that side
  const bench = must(furniture(w).find(p => p.id === 'bench'), "furniture(w).find(p => p.id === 'bench')");
  assert.deepEqual(turnsOf(w, bench), ['s', 'e', 'n', 'w']);
  assert.equal(benchSprite(w, areaHere(w).props.find(p => p.id === 'bench')), 'props/bench-broken.png');
  assert.deepEqual(refusals(play(w, 'move bench 62 150 e')), []);
  assert.equal(benchSprite(w, areaHere(w).props.find(p => p.id === 'bench')), 'props/bench-broken-e.png');
  for (const f of ['e', 'n', 'w']) assert.deepEqual(pngSize(`props/bench-broken-${f}.png`), pngSize(`props/bench-${f}.png`), `the broken bench facing ${f} is the mended one's size`);
  w.progress.unlocks.push('brewing');
  assert.equal(benchSprite(w, areaHere(w).props.find(p => p.id === 'bench')), 'props/bench-e.png');
  // in the air the turn goes one way round, without a sound
  play(w, 'tidy; tp 3.25 6.9; face s');
  assert.equal(liftablePiece(w)?.id, 'plant');
  play(w, 'interact');
  const turned: string[] = [], played: string[] = [];
  for (let i = 0; i < 4; i++) { played.push(...soundsForEvents(play(w, 'cast'))); turned.push(must(w.tower.held, 'w.tower.held').face); }
  assert.deepEqual(turned, ['e', 'n', 'w', 's']);
  assert.deepEqual(played, []);
}

// ---- the stairs to the workshop make room for themselves: what stands where they come goes back, the rest stays
{
  const w = fresh();
  play(w, 'move plant 48 72; move armchair 112 192; wait 1');
  assert.deepEqual(Object.keys(w.tower.layout).sort(), ['armchair', 'plant']);
  const old = saveText(w);
  play(w, 'floors 2; upgrade pot; wait 2');
  assert.deepEqual(Object.keys(w.tower.layout), ['armchair']);
  assert.equal(roomFault(w), null);
  // the same for a game saved before the stairs were in it
  const text = old.replace('"up":1,', '"up":2,');
  assert.notEqual(text, old);
  assert.deepEqual(Object.keys(must(loadSave(text), 'the save').tower.layout), ['armchair']);
  // and nothing can be put back in their way
  assert.ok(refusals(play(w, 'move plant 48 72')).length > 0);
}

// ---- the workshop's furniture moves too, each room keeps its own, and neither can move the other's
{
  const w = fresh('floors 3; area tower; move armchair 112 192; wait 1');
  assert.ok(!furniture(w).some(p => p.id === 'bench'), 'the bench has gone up to the workshop');
  assert.deepEqual(refusals(play(w, 'move bench 62 150')), ['move:unknown']);
  assert.deepEqual(refusals(play(w, 'move worktable 104 220')), ['move:far']);
  play(w, `area ${WORKSHOP}; wait 1`);
  assert.deepEqual(furniture(w).map(p => p.id).sort(), ['crates', 'jars', WORKBENCH, 'worktable']);
  assert.equal(roomFault(w), null);
  for (const p of furniture(w)) assert.equal(placeRefusal(w, p.id, { x: p.x, y: p.y }), null, `${p.id} fits its own spot`);
  assert.deepEqual(refusals(play(w, 'move armchair 112 192')), ['move:far']);
  // nothing goes over the hole the stairs come up through, or on their foot
  assert.deepEqual(refusals(play(w, 'move crates 222 160')), ['move:spot']);
  assert.ok(refusals(play(w, 'move crates 48 100')).length > 0);
  assert.deepEqual(refusals(play(w, 'move crates 160 240')), []);
  assert.deepEqual(Object.keys(w.tower.layout).sort(), ['armchair', 'crates']);
  // the bench is lifted, turned and set down as it was at home
  play(w, 'tp 4.4 3.6; face n; lock; cast; dodge; wait 1');
  assert.equal(heldProp(w), undefined);
  assert.deepEqual(must(loadSave(saveText(w)), 'the save').tower.layout, w.tower.layout);
  play(w, 'tidy');
  assert.deepEqual(Object.keys(w.tower.layout), ['armchair'], 'only this room is put back');
}

console.log('furniture ok');
