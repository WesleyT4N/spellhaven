// The canvas that is painted only when its picture changes (src/engine/heldDraw.ts): whatever is drawn, frame after
// frame, what stands on the canvas is what drawing straight onto it would have left, and a frame like the one before
// paints nothing.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import type { Ctx } from '../src/engine/gfx';
import { HeldCanvas } from '../src/engine/heldDraw';
import { tries } from './helpers/depth';

const isCtx = (v: object): v is Ctx => 'fillRect' in v && 'save' in v;
/** A 2D context for Node: keeps its state as a real one does, and writes down what each drawing call lands with. A wipe of the whole canvas empties the list. */
function paper(): { c: Ctx; marks: string[] } {
  const marks: string[] = [], saved: string[] = [];
  const state: Record<string, unknown> = { fillStyle: '#000', globalAlpha: 1, x: 0 };
  const calls: Record<string, (...a: number[]) => unknown> = {
    save: () => { saved.push(JSON.stringify(state)); },
    restore: () => { const s = saved.pop(); if (s) Object.assign(state, JSON.parse(s)); },
    translate: (x = 0) => { state.x = Number(state.x) + x; },
    clearRect: () => { marks.length = 0; },
    fillRect: (...a) => { marks.push(`${JSON.stringify(state)} rect ${a.join(' ')}`); },
    drawImage: (...a) => { marks.push(`${JSON.stringify(state)} image ${a.slice(1).join(' ')}`); },
    measureText: () => ({ width: 7 }),
  };
  const c = new Proxy(state, {
    get: (t, k) => (typeof k === 'string' ? calls[k] ?? t[k] : undefined),
    has: (t, k) => k in t || k in calls,
  });
  if (!isCtx(c)) throw new Error('the paper is not a context');
  return { c, marks };
}

type Op = readonly ['fill', string] | readonly ['alpha', number] | readonly ['rect', number] | readonly ['move', number] | readonly ['save'] | readonly ['restore'] | readonly ['dim'];
function draw(c: Ctx, ops: readonly Op[]): void {
  c.clearRect(0, 0, 10, 10);
  let open = 0;
  for (const o of ops) switch (o[0]) {
    case 'fill': c.fillStyle = o[1]; break;
    case 'alpha': c.globalAlpha = o[1]; break;
    case 'rect': c.fillRect(o[1], 0, 1, 1); break;
    case 'move': c.translate(o[1], 0); break;
    case 'save': c.save(); open++; break;
    case 'restore': if (open) { c.restore(); open--; } break;
    // reads the state back, as fading code does
    case 'dim': c.globalAlpha = c.globalAlpha / 2; break;
  }
  for (; open; open--) c.restore();
}

const op: fc.Arbitrary<Op> = fc.oneof(
  fc.constantFrom('#111', '#222').map(s => ['fill', s] as const), fc.constantFrom(0.25, 0.5).map(a => ['alpha', a] as const),
  fc.integer({ min: 0, max: 3 }).map(x => ['rect', x] as const), fc.integer({ min: 0, max: 2 }).map(x => ['move', x] as const),
  fc.constantFrom<Op>(['save'], ['restore'], ['dim']),
);
// frames picked from a few pictures, so many follow one just like them
const frames = fc.array(fc.array(op, { maxLength: 8 }), { minLength: 1, maxLength: 3 })
  .chain(kinds => fc.array(fc.record({ ops: fc.constantFrom(...kinds), wiped: fc.boolean() }), { maxLength: 12 }));

fc.assert(fc.property(frames, shown => {
  const real = paper(), held = new HeldCanvas(real.c, paper().c);
  let before = '';
  for (const { ops, wiped } of shown) {
    const plain = paper();
    draw(plain.c, ops);
    if (wiped) real.marks.length = 0;
    held.begin(); draw(held.c, ops);
    const painted = held.finish(wiped);
    assert.deepEqual(real.marks, plain.marks, 'the canvas shows what was drawn');
    if (!wiped && before === JSON.stringify(ops)) assert.equal(painted, false, 'the same frame again paints nothing');
    before = JSON.stringify(ops);
  }
}), { numRuns: tries(500) });

// a picture that may have been drawn on since is painted every time; what the owner vouches for is not
class Pic {}
Object.assign(globalThis, { HTMLImageElement: Pic });
const isPic = (v: object): v is HTMLImageElement => v instanceof Pic;
const isCanvas = (v: object): v is HTMLCanvasElement => 'known' in v;
const own = { known: true }, file = new Pic(), other = { known: false };
if (!isCanvas(own) || !isCanvas(other) || !isPic(file)) throw new Error('no pictures');
for (const [pic, again] of [[file, false], [own, false], [other, true]] as const) {
  const held = new HeldCanvas(paper().c, paper().c, own);
  const one = (): boolean => { held.begin(); held.c.drawImage(pic, 0, 0); return held.finish(false); };
  assert.equal(one(), true);
  assert.equal(one(), again);
}
// a picture lands as it was asked for: at a spot, stretched, or a part of it
{
  const real = paper(), plain = paper(), held = new HeldCanvas(real.c, paper().c);
  held.begin();
  for (const c of [held.c, plain.c]) { c.drawImage(file, 1, 2); c.drawImage(file, 1, 2, 0, 4); c.drawImage(file, 1, 2, 3, 4, 5, 6, 7, 0); }
  held.finish(false);
  assert.equal(real.marks.length, 3);
  assert.deepEqual(real.marks, plain.marks);
}

console.log('held drawing: ok');
