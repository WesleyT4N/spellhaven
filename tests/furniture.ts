// Moving the tower room's furniture: where a piece may stand, what the rest of the game sees once it has moved,
// the arranging screen, and the save.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { ARRANGE_USE, ROOM, tower } from '../src/game/areas/tower';
import { eventsOf, type GameEvent } from '../src/game/events';
import { GRID, areaIn, furniture, groundOf, placeRefusal, settle, turnsOf } from '../src/game/furniture';
import type { Act } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { nearBed } from '../src/game/time';
import { nearUse } from '../src/game/tower';
import { useHint } from '../src/game/useHint';
import { areaHere, newWorld, type World } from '../src/game/world';
import { NO_UI, type UiInput } from '../src/scenes/controls';
import { ArrangeOverlay, type Carried } from '../src/scenes/overlays/arrange';
import { soundsForEvents, SOUNDS } from '../src/scenes/sound';
import { USE_NAME } from '../src/scenes/touch';

const refusals = (events: GameEvent[]): string[] => eventsOf(events, 'act-refused').map(e => `${e.act}:${e.reason}`);
const fresh = (script = 'area tower'): World => { const w = newWorld(3); play(w, script); return w; };
const at = (w: World, id: string): { x: number; y: number } => { const p = areaHere(w).props.find(q => q.id === id)!; return { x: p.x, y: p.y }; };

/** Everything the room must still be, however the furniture stands: every piece on the floor and on no other, the mage on free ground, and the door, the bed and the bench within his reach. */
export function assertRoom(w: World): void {
  const area = areaIn(w, 'tower'), m = w.mage;
  const solid = area.props.filter(p => p.solid && !p.id.startsWith('edge-'));
  for (const p of furniture(w)) {
    const g = groundOf(p);
    assert.ok(p.x - g.halfW >= ROOM.x0 && p.x + g.halfW <= ROOM.x1 && p.y - g.up >= ROOM.y0 && p.y + g.down <= ROOM.y1, `${p.id} is on the floor`);
    if (p.solid) for (const q of solid) {
      if (q.id === p.id) continue;
      const apart = Math.abs(p.x - q.x) >= g.halfW + q.solid!.halfW || p.y + g.down <= q.y - q.solid!.up || p.y - g.up >= q.y + q.solid!.down;
      assert.ok(apart, `${p.id} stands clear of ${q.id}`);
    }
  }
  if (m.area !== 'tower') return;
  assert.ok(canStand(area, m.x, m.y, m.feet), 'the mage is on free ground');
  const need = area.props.filter(p => p.use === 'bed' || p.use === 'bench'), found = new Set<string>();
  let out = false;
  const start = { x: Math.round(m.x), y: Math.round(m.y) }, seen = new Set([`${start.x},${start.y}`]), queue = [start];
  while (queue.length) {
    const p = queue.pop()!;
    if (area.exits.some(e => p.x >= e.x0 - 8 && p.x <= e.x1 + 8 && p.y >= e.y0 - 8)) out = true;
    for (const q of need) {
      const s = q.solid!;
      if (Math.hypot(Math.max(q.x - s.halfW - p.x, 0, p.x - q.x - s.halfW), Math.max(q.y - s.up - p.y, 0, p.y - q.y - s.down)) <= 36) found.add(q.id);
    }
    for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) {
      const q = { x: p.x + dx, y: p.y + dy }, k = `${q.x},${q.y}`;
      if (!seen.has(k) && canStand(area, q.x, q.y, m.feet)) { seen.add(k); queue.push(q); }
    }
  }
  assert.ok(out, 'he can walk to the door');
  assert.deepEqual([...found].sort(), need.map(p => p.id).sort(), 'the bed and the bench are within reach');
}

// ---- which pieces move
{
  const w = fresh();
  assert.deepEqual(furniture(w).map(p => p.id).sort(), ['armchair', 'bed', 'bench', 'plant', 'rug', 'shelf', 'tea-table']);
  for (const id of ['room', 'fireplace', 'mat', 'edge-top']) assert.ok(!tower.props.find(p => p.id === id)!.movable, `${id} stays where it is`);
  // every piece can stand where the room first has it, so it can always be put back
  for (const p of furniture(w)) assert.equal(placeRefusal(w, p.id, { x: p.x, y: p.y }), null, `${p.id} fits its own spot`);
  // an untouched room is the fixed area itself
  assert.equal(areaIn(w, 'tower'), areaOf('tower'));
  assert.equal(areaIn(w, 'town'), areaOf('town'));
}

// ---- a move: onto the grid, seen by everything that asks the World for the room
{
  const w = fresh();
  const ev = play(w, 'move armchair 101 203');
  assert.deepEqual(eventsOf(ev, 'furniture-moved'), [{ type: 'furniture-moved', prop: 'armchair', x: 96, y: 208, face: 's' }]);
  assert.deepEqual(at(w, 'armchair'), { x: 96, y: 208 });
  assert.equal(at(w, 'armchair').x % GRID, 0);
  assert.deepEqual(soundsForEvents(ev), ['furniture-set']);
  // the fixed area is untouched, and the floor it stood on is free while its new spot is not
  assert.deepEqual([tower.props.find(p => p.id === 'armchair')!.x, tower.props.find(p => p.id === 'armchair')!.y], [198, 126]);
  assert.ok(canStand(areaHere(w), 198, 122, w.mage.feet) && !canStand(areaHere(w), 96, 204, w.mage.feet));
  assert.ok(!canStand(areaOf('tower'), 198, 122, w.mage.feet));
  // the bed and the bench are found where they stand now
  play(w, 'tp 4.4 5.9; move bed 176 208');
  assert.ok(nearBed(w) && nearUse(w, 'bed'));
  play(w, 'tp 7 8');
  assert.ok(!nearBed(w), 'nothing is left where the bed was');
  // a save keeps the layout, and a save from before furniture moved gets an empty one
  const back = loadSave(saveText(w))!;
  assert.deepEqual(back.tower.layout, w.tower.layout);
  assert.deepEqual(at(back, 'bed'), at(w, 'bed'));
  const old = JSON.parse(saveText(w)) as { world: { tower: { layout?: unknown } } };
  delete old.world.tower.layout;
  assert.deepEqual(loadSave(JSON.stringify(old))!.tower.layout, {});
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
  const shelf = areaHere(w).props.find(p => p.id === 'shelf')!, g = groundOf(shelf);
  assert.deepEqual([shelf.x + g.halfW, shelf.y + g.down], [ROOM.x1, ROOM.y1]);
  // the rug lies flat: it may go under furniture, and furniture and the mage may stand on it, but not under the fireplace
  assert.deepEqual(refusals(play(w, 'move rug 112 180; move armchair 112 208; move plant 112 206')), ['move:spot']);
  assert.deepEqual(at(w, 'armchair'), { x: 112, y: 208 });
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
  let moved = 0, shut = 0;
  for (let i = 0; i < 600; i++) {
    const ev = play(w, `move ${ids[rnd(ids.length)]} ${ROOM.x0 + rnd(ROOM.x1 - ROOM.x0)} ${ROOM.y0 + rnd(ROOM.y1 - ROOM.y0)}`);
    moved += eventsOf(ev, 'furniture-moved').length;
    shut += refusals(ev).filter(r => r === 'move:way').length;
    assertRoom(w);
  }
  assert.ok(moved > 100 && shut > 0, `${moved} moves landed and ${shut} were refused for shutting something off`);
}

// ---- using a piece with nothing else to do opens the arranging screen; the bed and the bench keep their own use
{
  const w = fresh('area tower; tp 6.19 4.45; face n');
  assert.equal(useHint(w), 'arrange');
  assert.equal(USE_NAME.arrange, 'Move');
  assert.deepEqual(eventsOf(play(w, 'interact'), 'interact').map(e => e.use), [ARRANGE_USE]);
  assert.equal(tower.props.find(p => p.id === 'bed')!.use, 'bed');
  assert.equal(tower.props.find(p => p.id === 'bench')!.use, 'bench');
  for (const name of ['furniture-lift', 'furniture-set', 'furniture-turn'] as const) assert.ok(SOUNDS[name], `${name} has a sound`);
}

// ---- the arranging screen
{
  const w = fresh();
  const asked: Act[] = [], played: string[] = [];
  const o = new ArrangeOverlay(w, a => { asked.push(a); play(w, `move ${(a as { prop: string }).prop} ${(a as { x: number }).x} ${(a as { y: number }).y}`); }, () => ({ x: 0, y: 0 }), n => played.push(n), 'armchair');
  const key = (k: Partial<UiInput>): 'close' | void => o.update({ ...NO_UI, ...k });
  const held = (): Carried | null => o.carried;
  assert.equal(o.selected, 'armchair');
  // the walk keys choose the next piece that way
  key({ left: true });
  assert.equal(o.selected, 'rug');
  key({ right: true });
  assert.equal(o.selected, 'shelf');
  o.selected = 'armchair';
  // pick it up, slide it two steps down, and set it down
  key({ confirm: true });
  assert.equal(held()?.moved, false);
  assert.deepEqual(played, ['furniture-lift']);
  key({ down: true }); key({ down: true });
  const want = settle(w, 'armchair', 198, 126 + GRID);
  assert.deepEqual([held()!.x, held()!.y, held()!.ok], [want.x, want.y + GRID, true]);
  key({ confirm: true });
  assert.equal(held(), null);
  assert.deepEqual(asked, [{ kind: 'move', prop: 'armchair', x: want.x, y: want.y + GRID, face: 's' }]);
  assert.deepEqual(at(w, 'armchair'), { x: want.x, y: want.y + GRID });
  // a spot the rules refuse is shown as such and cannot be set down on; Esc puts the piece back
  key({ confirm: true });
  for (let i = 0; i < 12; i++) key({ down: true });
  key({ left: true }); key({ left: true }); key({ left: true });
  assert.equal(held()!.ok, false, 'in the doorway');
  key({ confirm: true });
  assert.ok(held(), 'still in hand');
  assert.equal(played[played.length - 1], 'refuse');
  key({ cancel: true });
  assert.equal(held(), null);
  assert.equal(asked.length, 1);
  // a drag: press on a piece, move, let go
  const p = at(w, 'plant');
  key({ tap: { x: p.x, y: p.y - 10 }, point: { x: p.x, y: p.y - 10 } });
  assert.equal(held()?.id, 'plant');
  key({ point: { x: 120, y: 190 } });
  key({ drop: { x: 120, y: 190 } });
  assert.equal(held(), null);
  assert.deepEqual(at(w, 'plant'), { x: 128, y: 208 });
  // a tap that does not move leaves it in hand, and let go where it cannot stand it goes back
  key({ tap: { x: 128, y: 198 } });
  assert.equal(held()?.id, 'plant');
  key({ cancel: true });
  key({ tap: { x: 128, y: 198 }, point: { x: 128, y: 198 } });
  key({ point: { x: 144, y: 60 } });
  key({ drop: { x: 144, y: 60 } });
  assert.equal(held(), null);
  assert.deepEqual(at(w, 'plant'), { x: 128, y: 208 });
  // Esc with nothing in hand closes
  assert.equal(key({ cancel: true }), 'close');
}

// ---- turning: a piece takes its other look and the ground that look blocks, and keeps it through a save
{
  const w = fresh();
  const ev = play(w, 'move armchair 112 208 e');
  assert.deepEqual(eventsOf(ev, 'furniture-moved').map(e => e.face), ['e']);
  const chair = areaHere(w).props.find(p => p.id === 'armchair')!;
  assert.equal(chair.sprite, 'props/armchair-e.png');
  assert.deepEqual(chair.solid, { halfW: 13, up: 14, down: 0 });
  assert.deepEqual(w.tower.layout.armchair, { x: 112, y: 208, face: 'e' });
  assert.equal(areaHere(loadSave(saveText(w))!).props.find(p => p.id === 'armchair')!.sprite, 'props/armchair-e.png');
  // moved again without a facing, it stays turned; turned south it is the room's own picture again
  play(w, 'move armchair 112 192');
  assert.equal(areaHere(w).props.find(p => p.id === 'armchair')!.face, 'e');
  play(w, 'move armchair 112 192 s');
  assert.equal(areaHere(w).props.find(p => p.id === 'armchair')!.sprite, 'props/armchair.png');
  assert.deepEqual(refusals(play(w, 'move armchair 112 192 up')), ['move:unknown']);
  // the unmended bench has one look only: it turns once it is mended
  const bench = furniture(w).find(p => p.id === 'bench')!;
  assert.deepEqual(turnsOf(w, bench), ['s']);
  assert.deepEqual(refusals(play(w, 'move bench 62 150 e')), ['move:locked']);
  w.progress.unlocks.push('brewing');
  assert.deepEqual(turnsOf(w, bench), ['s', 'e', 'n', 'w']);
  assert.deepEqual(refusals(play(w, 'move bench 62 150 e')), []);
  assert.equal(areaHere(w).props.find(p => p.id === 'bench')!.sprite, 'props/bench-e.png');
  // on the arranging screen the turn key turns the piece in hand, one way round
  const played: string[] = [];
  const o = new ArrangeOverlay(w, () => {}, () => ({ x: 0, y: 0 }), n => played.push(n), 'plant');
  o.update({ ...NO_UI, confirm: true });
  const turned: string[] = [];
  for (let i = 0; i < 4; i++) { o.update({ ...NO_UI, tab: true }); turned.push(o.carried!.face); }
  assert.deepEqual(turned, ['e', 'n', 'w', 's']);
  assert.deepEqual(played, ['furniture-lift', 'furniture-turn', 'furniture-turn', 'furniture-turn', 'furniture-turn']);
}

console.log('furniture ok');
