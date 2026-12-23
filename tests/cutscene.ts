// The cutscenes without a screen: the camera that eases from shot to shot (src/scenes/shots.ts), the shots each
// cutscene has for its lines, and how one runs (src/scenes/overlays/cutscene.ts): what it waits for, what a press
// does, and that it starts and ends on the view of play.
import assert from 'node:assert/strict';
import { newActor } from '../src/game/actors';
import { CARDS } from '../src/game/data/story';
import { must } from '../src/must';
import { NO_UI, type UiInput } from '../src/scenes/controls';
import { CutsceneOverlay, MemoryOverlay, type CutHost, type CutScene } from '../src/scenes/overlays/cutscene';
import { arrivalShots, duskShots, memoryShots, Rig, roomShots, scoutShots, type Shot } from '../src/scenes/shots';

const PRESS: UiInput = { ...NO_UI, confirm: true }, CANCEL: UiInput = { ...NO_UI, cancel: true };
const FIELDS = ['x', 'y', 'zoom', 'pitch', 'turn'] as const;
const shot = (x: number, zoom = 1.5): Shot => ({ x, y: 100, zoom, pitch: 30, turn: 5 });

// ---- the camera
{
  const rig = new Rig(shot(0)), next = { x: 400, y: 300, zoom: 1, pitch: 45, turn: -8 };
  rig.aim(next);
  let was = rig.now.x, fastest = 0, speed = 0;
  for (let i = 0; i < 300; i++) {
    rig.step();
    const v = rig.now.x - was;
    assert.ok(v >= -1e-6 && rig.now.x <= next.x + 1e-6, `it neither turns back nor swings past, step ${i}`);
    assert.ok(Math.abs(v - speed) < 2, `it starts and stops without a jerk, step ${i}`);
    was = rig.now.x; speed = v; fastest = Math.max(fastest, v);
  }
  assert.ok(fastest < 12, 'it never races');
  for (const f of FIELDS) if (f !== 'zoom') assert.ok(Math.abs(rig.now[f] - next[f]) < 0.5, `it arrives: ${f}`);
  assert.ok(rig.now.zoom > next.zoom && rig.now.zoom < next.zoom * 1.15, 'it creeps closer while it holds a shot');
  for (let i = 0; i < 2000; i++) rig.step();
  assert.ok(rig.now.zoom < next.zoom * 1.15, 'and stops creeping in the end');
}

// ---- a shot for every line there is
{
  const a = { x: 100, y: 100 }, b = { x: 300, y: 120 };
  const made: ReadonlyArray<readonly [string, number, (n: number) => Shot[]]> = Object.entries(CARDS).map(([id, lines]) => [id, lines.length,
    id === 'opening' ? n => arrivalShots(n, a, b) : id.startsWith('scout') ? n => scoutShots(n, a) : id.startsWith('dusk') ? n => duskShots(n, a, b) : n => roomShots(n, a, [b, a])] as const);
  assert.ok(made.length >= 12);
  for (const [id, n, shots] of [...made, ['a memory', 5, (n: number) => memoryShots(n, a, b)] as const]) {
    const s = shots(n);
    assert.equal(s.length, n, `${id} has a shot for each line`);
    for (const x of s) assert.ok(x.zoom >= 0.7 && x.zoom <= 2.2 && x.pitch >= 20 && x.pitch <= 60 && Math.abs(x.turn) <= 12, `${id}: a shot the stage can show`);
    for (let i = 1; i < n; i++) assert.ok(FIELDS.some(f => must(s[i], 'a shot')[f] !== must(s[i - 1], 'a shot')[f]), `${id}: line ${i + 1} is not seen as the one before it`);
  }
  for (const x of roomShots(4, a, [b])) assert.ok(Math.abs(x.turn) <= 4, 'a room is hardly turned: its walls are a cutaway');
}

// ---- how one runs
/** Step a cutscene until it closes (or `most` steps have passed), with what is pressed at each step. Gives the steps it took and the biggest change in how far the view has gone. */
function runOut(o: CutsceneOverlay, host: CutHost, ui: (step: number) => UiInput, most = 4000): { steps: number; closed: boolean; jump: number; went: number } {
  let was = host.cut?.away ?? 0, jump = 0, went = was;
  for (let i = 1; i <= most; i++) {
    const closed = o.update(ui(i)) === 'close', away = host.cut?.away ?? 0;
    jump = Math.max(jump, Math.abs(away - was)); went = Math.max(went, away); was = away;
    if (closed) return { steps: i, closed, jump, went };
  }
  return { steps: most, closed: false, jump, went };
}
const scene = (more: Partial<CutScene>): CutScene => ({ lines: ['one', 'two', 'three'], shots: [shot(0), shot(50), shot(90)], opens: 'away', ...more });
{
  // it may lie under the day's summary: until its first step the view is the one of play
  const host: CutHost = { cut: null }, o = new CutsceneOverlay(host, scene({}));
  assert.equal(host.cut, null);
  // left alone it goes out, moves on by itself and comes back, never with a jump
  const r = runOut(o, host, () => NO_UI);
  assert.ok(r.closed && r.went === 1 && r.jump < 0.05, 'out to the shot and back, smoothly');
  assert.ok(r.steps > 600, 'with time to read each line');
  assert.equal(host.cut, null, 'the view is the one of play again');
}
{
  // a key held down, or tapped again and again, does not run through the lines before they are seen
  const host: CutHost = { cut: null }, r = runOut(new CutsceneOverlay(host, scene({ opens: 'here' })), host, () => PRESS);
  assert.ok(r.closed && r.steps > 90 && r.steps < 160, `every line is up for a moment (${r.steps})`);
}
{
  // a page of the story waits on its last line until it is read
  const host: CutHost = { cut: null }, o = new CutsceneOverlay(host, scene({ opens: 'dark', waits: true }));
  o.update(NO_UI);
  assert.equal(host.cut?.away, 1, 'coming up from black it is on its shot at once');
  assert.equal(runOut(o, host, () => NO_UI).closed, false);
  const r = runOut(o, host, () => PRESS);
  assert.ok(r.closed && r.steps < 70 && r.jump < 0.05);
}
for (const at of [1, 40, 100, 200]) {
  // cancel cuts it short from anywhere, and the view still goes back smoothly
  const host: CutHost = { cut: null }, r = runOut(new CutsceneOverlay(host, scene({})), host, i => (i === at ? CANCEL : NO_UI));
  assert.ok(r.closed && r.steps <= at + 60 && r.jump < 0.05, `cancelled at step ${at}`);
}
{
  // whoever flees is seen in it, and runs once the last line has been read
  const scout = newActor({ id: 'cut:0', kind: 'monster', team: 'wild', row: 'bramble-imp', x: 100, y: 100, maxHp: 1 });
  const host: CutHost = { cut: null }, o = new CutsceneOverlay(host, scene({ lines: ['one'], cast: [{ actor: scout, flees: { x: 2, y: 0 } }] }));
  for (let i = 0; i < 100; i++) o.update(NO_UI);
  assert.deepEqual([host.cut?.extras, scout.x], [[scout], 100], 'it stands there while the line is up');
  assert.ok(runOut(o, host, () => PRESS).closed && scout.x > 180, 'and runs off');
}
{
  // the last mage: a press writes her line out, the next one moves on; she fades as the view goes back
  const host: CutHost = { cut: null }, who = { x: 0, y: 0, lines: ['A line long enough to take a while to say.', 'Bye.'], name: 'The Last Mage', speaker: 'last-mage', draw: () => {}, bust: () => undefined };
  const o = new MemoryOverlay(host, who, memoryShots(2, { x: 0, y: 0 }, { x: 60, y: 0 }));
  while (!o.saying) o.update(NO_UI);
  o.update(NO_UI);
  assert.equal(host.cut?.ghost?.talking, true);
  o.update(PRESS);
  assert.equal(host.cut?.ghost?.talking, false, 'written out');
  o.update(PRESS); o.update(NO_UI);
  assert.equal(host.cut?.ghost?.talking, true, 'the next line');
  o.update(CANCEL);
  for (let i = 0; i < 30; i++) o.update(NO_UI);
  assert.equal(host.cut?.ghost?.shown, 0, 'she is gone before the view is back');
  assert.ok(runOut(o, host, () => NO_UI, 60).closed);
}
console.log('cutscene ok');
