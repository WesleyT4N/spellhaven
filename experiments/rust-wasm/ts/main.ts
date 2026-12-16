// The browser side of the TypeScript twin: crate/src/web.rs line for line. The fixed 60 Hz loop, keyboard and
// touch input, the mage on the stage, the frame timer.
import { inkOutline } from '../../../src/engine/ink';
import { DIRS, newMage, stepMage, vecOf, STEP_HZ, type Intent } from './mage';
import { Stage, type Look } from './stage';
import { readTown, townH, townW } from './town';

const H = 384, STEP_MS = 1000 / STEP_HZ;
const WALK_AT = [0, 0], DODGE_AT = [400, 0], IDLE_AT = [0, 530];
const ROWS = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west'];
const LEAN = -0.2618657 * 1.25, REACH = 0.1430901 * 1.5;
const LOOK: Look = { ambient: [1.03, 1.03, 1.03], fog: [0.66, 0.8, 0.84], shadowTint: [0.6, 0.6, 0.84], shadowAlpha: 0.8, shaft: [1, 0.86, 0.6, 0.1], bloom: 0.55, dofRange: 120, dofFall: 300, vignette: 0.28 };

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
declare const TOWN_BIN_B64: string;

/** An image's pixels, inked (ink.json: one pixel round the outside, tinted), on a canvas one pixel bigger all round. */
function inked(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth + 2, h = img.naturalHeight + 2, cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = cv.getContext('2d')!;
  g.drawImage(img, 1, 1);
  const data = g.getImageData(0, 0, w, h);
  inkOutline(data.data, w, h, { color: '#17121c', corners: false, tint: 1 });
  g.putImageData(data, 0, 0);
  return cv;
}

async function start(): Promise<void> {
  const raw = new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(TOWN_BIN_B64), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const town = readTown(raw);
  const canvas = el<HTMLCanvasElement>('stage');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: false });
  if (!gl) throw new Error('no WebGL2');
  const stage = new Stage(gl);
  stage.picture('ground', el<HTMLImageElement>('ground-png'));
  stage.picture('atlas0', el<HTMLImageElement>('atlas-png'));
  stage.grid(town.gridW, town.gridH, town.water);
  stage.scenery(town.panels, town.cards, town.shadows);
  const sheet = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = sheet.getContext('2d')!;
  for (const [id, at] of [['walk-png', WALK_AT], ['dodge-png', DODGE_AT], ['idle-png', IDLE_AT]] as const) g.drawImage(inked(el<HTMLImageElement>(id)), at[0], at[1]);
  stage.picture('atlas1', sheet);

  const mage = newMage(town.start.x, town.start.y);
  const keys = new Set<string>();
  let dodgePressed = false, autoDash = false, stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  let viewW = 640, step = 0, last = performance.now(), owed = 0, stale = true;
  let tSince = 0, tFrames = 0, tMs = 0, tWorst = 0, tGap = 0, tSteps = 0, dodges = 0;

  function intent(): Intent {
    const k = (c: string[]): boolean => c.some(c => keys.has(c));
    let x = +k(['KeyD', 'ArrowRight']) - +k(['KeyA', 'ArrowLeft']), y = +k(['KeyS', 'ArrowDown']) - +k(['KeyW', 'ArrowUp']);
    if (stick) {
      const dx = stick.x - stick.ox, dy = stick.y - stick.oy;
      if (Math.hypot(dx, dy) > 14) {
        const d = ((Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) % 8) + 8) % 8, [vx, vy] = vecOf(d);
        x = Math.abs(vx) > 0.1 ? Math.sign(vx) : 0; y = Math.abs(vy) > 0.1 ? Math.sign(vy) : 0;
      }
    }
    const dodge = dodgePressed || (autoDash && (x !== 0 || y !== 0) && mage.dodgeCd === 0);
    dodgePressed = false;
    return { x, y, dodge };
  }
  function update(): void { if (stepMage(town, mage, intent())) dodges++; step++; }

  function fit(): void {
    const vw = innerWidth, vh = innerHeight, a = Math.min(21 / 9, Math.max(4 / 3, vw / vh));
    viewW = 2 * Math.round(H * a / 2);
    const s = Math.min(vw / viewW, vh / H), cw = Math.floor(viewW * s), ch = Math.floor(H * s);
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    const dpr = devicePixelRatio || 1, k = Math.min(1, 1600 / (ch * dpr));
    canvas.width = Math.max(1, Math.round(cw * dpr * k)); canvas.height = Math.max(1, Math.round(ch * dpr * k));
    stale = true;
  }

  function draw(): void {
    const m = mage, tw = townW(town), th = townH(town);
    const camX = Math.round(Math.max(0, Math.min(tw - viewW, m.x - viewW / 2))), camY = Math.round(Math.max(0, Math.min(th - H, m.y - H / 2)));
    stage.begin({ x: camX, y: camY, viewW, viewH: H });
    const mx = Math.round(m.x), my = Math.round(m.y), foot = m.y, row = ROWS.indexOf(DIRS[m.dir]);
    let u: number, v: number, size: number, x: number, y: number;
    if (m.state === 'idle') { u = IDLE_AT[0] + 1 + m.dir * 48; v = IDLE_AT[1] + 1; size = 48; x = mx - 32 + 8; y = my - 52 + 8; }
    else if (m.state === 'walk') { const f = Math.floor(m.t * 10 / STEP_HZ) % 6; u = WALK_AT[0] + 1 + f * 64; v = WALK_AT[1] + 1 + row * 64; size = 64; x = mx - 32; y = my - 52; }
    else { const f = Math.min(3, Math.floor(m.t * 17 / STEP_HZ)); u = DODGE_AT[0] + 1 + f * 64; v = DODGE_AT[1] + 1 + row * 64; size = 64; x = mx - 32; y = my - 52; }
    if (m.state === 'dodge') for (const [back, fade] of [[5, 0.8], [2.5, 0.6]]) { const bx = m.vx * back, by = m.vy * back; stage.card(1, u, v, size, size, x - bx, y - by, foot - by, fade); }
    stage.card(1, u, v, size, size, x, y, foot, 0);
    stage.shade(1, u, v, size, size, x, y, foot, LEAN, REACH);
    stage.blob(mx, foot, 7);
    const t = step / 60, cx = camX + viewW / 2, cy = camY + H / 2, BW = 760, BH = 560;
    for (let i = 0; i < 46; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123, hx = a - Math.floor(a), hy = b - Math.floor(b);
      const wx = hx * BW + Math.sin(t * 0.21 + i) * 26 + t * 3, wy = hy * BH + Math.cos(t * 0.17 + i * 1.7) * 18;
      const gx = cx - BW / 2 + ((wx - cx) % BW + BW) % BW, gy = cy - BH * 0.62 + ((wy - cy) % BH + BH) % BH;
      const hgt = 14 + (i * 37 % 60) + Math.sin(t * 0.5 + i * 2.1) * 6, k = 0.5 + 0.5 * Math.sin(t * 0.9 + i);
      stage.glow(gx, gy, hgt, 1.6, 0.9 * k, 0.85 * k, 0.6 * k);
    }
    stage.end(LOOK, t, { x: m.x, y: m.y });
  }

  function frame(now: number): void {
    const gap = now - last;
    owed += Math.min(100, now - last); last = now;
    const began = performance.now();
    let steps = 0;
    while (owed >= STEP_MS) { update(); owed -= STEP_MS; steps++; }
    if (steps > 0 || stale) {
      draw(); stale = false;
      const took = performance.now() - began;
      tFrames++; tMs += took; tWorst = Math.max(tWorst, took);
    }
    tGap = Math.max(tGap, gap); tSteps = Math.max(tSteps, steps);
    if (now - tSince >= 1000) {
      el('timer').textContent = `${Math.round(tFrames * 1000 / (now - tSince))} fps  ${(tMs / Math.max(1, tFrames)).toFixed(1)} ms  worst ${tWorst.toFixed(1)}  gap ${tGap.toFixed(0)}  steps ${tSteps}  dodges ${dodges}`;
      tSince = now; tFrames = 0; tMs = 0; tWorst = 0; tGap = 0; tSteps = 0;
    }
    requestAnimationFrame(frame);
  }

  fit();
  addEventListener('resize', fit);
  addEventListener('keydown', e => {
    if (e.code.startsWith('Shift') && !e.repeat) dodgePressed = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  for (const kind of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    addEventListener(kind, e => { if (!(e.target as Element | null)?.closest?.('button')) e.preventDefault(); }, { passive: false });
  }
  el('dash').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dodgePressed = true; });
  const showStick = (at: [number, number, number, number] | null): void => {
    const base = el('stick'), knob = el('knob');
    if (!at) { base.style.display = 'none'; return; }
    const [ox, oy, px, py] = at; let dx = px - ox, dy = py - oy; const l = Math.hypot(dx, dy);
    if (l > 40) { dx *= 40 / l; dy *= 40 / l; }
    base.style.display = 'block';
    base.style.transform = `translate(${ox - 50}px, ${oy - 50}px)`;
    knob.style.transform = `translate(${dx + 30}px, ${dy + 30}px)`;
  };
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || e.clientX > innerWidth * 0.55) return;
    stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    showStick([e.clientX, e.clientY, e.clientX, e.clientY]);
  }, { passive: true });
  addEventListener('pointermove', e => { if (stick?.id === e.pointerId) { stick.x = e.clientX; stick.y = e.clientY; showStick([stick.ox, stick.oy, stick.x, stick.y]); } }, { passive: true });
  for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, e => { if (stick?.id === (e as PointerEvent).pointerId) { stick = null; showStick(null); } }, { passive: true });
  const auto = el('auto');
  auto.onclick = () => { auto.classList.toggle('on'); autoDash = auto.classList.contains('on'); };
  requestAnimationFrame(frame);
}

Promise.all([...document.querySelectorAll<HTMLImageElement>('img.src')].map(i => i.decode()))
  .then(() => { const t0 = performance.now(); return start().then(() => console.log('started in', (performance.now() - t0).toFixed(1), 'ms')); })
  .catch(e => { el('err').textContent = `Could not start: ${e}`; throw e; });
