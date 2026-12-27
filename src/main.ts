import './assetUrls';
import { assetData, inkImages, loadImages, loadModels } from './engine/assets';
import type { InkRule } from './engine/ink';
import { initAudio } from './engine/audio';
import { H, setView, view, type Ctx } from './engine/gfx';
import { HeldCanvas } from './engine/heldDraw';
import { endStep, initInput, releaseAll, touchTyping } from './engine/input';
import { roomFor, setShownRows, type Room } from './engine/keyboardRoom';
import { dev, installDevHook } from './dev/hook';
import { installDevMenus, openingWorld } from './dev/devMenus';
import { installLab } from './dev/lab';
import { DEV_TOOLS } from './flags';
import { STEP_HZ } from './game/clock';
import { getScene, setScene } from './scenes/scene';
import { applyVolumes } from './scenes/sound';
import { settings } from './scenes/settings';
import { feelFrame, feelStill } from './scenes/menuFeel';
import { PlayScene } from './scenes/play';
import { TitleScene } from './scenes/title';
import { loadUiFonts, setTextPixels, uiFont } from './scenes/ui';
import { hd, installHd } from './scenes/hdView';
import { elementById } from './guards';
import { must } from './must';

// The game draws at its own small resolution (384 game pixels tall) on an offscreen layer, which is then scaled
// up to the window with no smoothing so the pixel art stays crisp. Text is drawn afterwards straight onto the
// screen, so it is sharp at any zoom.
const canvas = elementById('game', HTMLCanvasElement);
const context = (cv: HTMLCanvasElement): Ctx => must(cv.getContext('2d'), 'a 2D canvas');
const layerCanvas = document.createElement('canvas');
// both are painted only when what is on them changes (engine/heldDraw.ts)
const layerHeld = new HeldCanvas(context(layerCanvas), context(document.createElement('canvas'))), layer = layerHeld.c;
const screenHeld = new HeldCanvas(context(canvas), context(document.createElement('canvas')), layerCanvas), c = screenHeld.c;
/** The HD stage's canvas lies under the game's: where a scene shows its world on the stage, the game's canvas is left clear. */
const hdCanvas = elementById('hd', HTMLCanvasElement);

/** Screen pixels per game pixel. */
let scale = 1;
/** The most rows of pixels the HD stage was last sized for (the dev build can change it: dev/hook.ts). */
let stageRows = 1600;

/** The size the game was last laid out for. */
let room: Room | null = null;
/** Is a name being typed on a touch screen? */
let typing = false;

// The screen takes the window's shape (between 4:3 and 21:9) and shows more of the town instead of black bars.
// A phone's keyboard does not make the game smaller (engine/keyboardRoom.ts).
function fit(): void {
  const seen = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
  room = roomFor(room, { w: window.innerWidth, h: window.innerHeight, seen }, typing);
  const vw = room.w, vh = room.h;
  setView(vw / vh);
  if (layerCanvas.width !== view.w || layerCanvas.height !== H) {
    layerCanvas.width = view.w; layerCanvas.height = H;
  }
  const s = Math.min(vw / view.w, vh / H);
  const cw = Math.floor(view.w * s), ch = Math.floor(H * s);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  // with the keyboard up the game is held at the top of the window, and its foot runs on under the keyboard
  document.body.style.alignItems = room.covered ? 'flex-start' : '';
  if (window.scrollY) window.scrollTo(0, 0);
  setShownRows(room.covered ? seen / s : H);
  const dpr = window.devicePixelRatio || 1;
  const backW = Math.max(1, Math.round(cw * dpr)), backH = Math.max(1, Math.round(ch * dpr));
  if (canvas.width !== backW || canvas.height !== backH) { canvas.width = backW; canvas.height = backH; }
  scale = canvas.width / view.w;
  setTextPixels(scale);
  stageRows = DEV_TOOLS ? dev.stageRows : 1600;
  stale = true; // resizing a canvas wipes it
}

/**
 * Lay the HD stage's canvas over the part of the screen the scene shows its world in: all of it, or what
 * `worldPart` says. The stage fills its canvas, so a canvas wider than the view it draws would stretch the world.
 * It draws at the screen's own resolution, up to a limit, or at the share of that the player picked in the options.
 */
function placeStage(part: { x: number; w: number } | null): void {
  const { x, w } = part ?? { x: 0, w: view.w }, k = Math.min(1, stageRows / canvas.height) * settings().resolution;
  const hw = Math.max(1, Math.round(canvas.width * w / view.w * k)), hh = Math.max(1, Math.round(canvas.height * k));
  if (hdCanvas.width !== hw || hdCanvas.height !== hh) { hdCanvas.width = hw; hdCanvas.height = hh; }
  const left = `${x / view.w * 100}%`, width = `${w / view.w * 100}%`;
  if (hdCanvas.style.left !== left) hdCanvas.style.left = left;
  if (hdCanvas.style.width !== width) hdCanvas.style.width = width;
}

function draw(): void {
  const scene = getScene();
  if (!scene) return;
  placeStage(scene.worldPart?.() ?? null);
  layerHeld.begin();
  layer.imageSmoothingEnabled = false;
  layer.fillStyle = '#000';
  layer.fillRect(0, 0, view.w, H);
  hd.drew = false;
  scene.draw(layer);
  const newLayer = layerHeld.finish(stale);
  hdCanvas.style.visibility = hd.drew ? 'visible' : 'hidden';
  screenHeld.begin();
  c.imageSmoothingEnabled = false;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(layerCanvas, 0, 0, canvas.width, canvas.height);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  scene.drawText?.(c, scale);
  // no stage: the device has no WebGL2 (or a shader failed), and there is no other way to show the world
  if (!hd.stage) {
    c.font = uiFont(16); c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(20, 16, 30, 0.8)'; c.fillRect(0, H - 22, view.w, 18);
    c.fillStyle = '#fff'; c.fillText('This device cannot draw the world (it needs WebGL2).', view.w / 2, H - 20);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
  if (DEV_TOOLS && dev.timing) drawTiming(scale);
  screenHeld.finish(stale || newLayer);
}

// The Cheats menu's frame timer (dev build): frames drawn a second and the script time of one, averaged over the
// last second, with the slowest of that second, the longest wait between two frames (ms) and the most steps one frame
// had to take to catch up. It is how the game is timed on a real phone.
const timing = { since: 0, frames: 0, ms: 0, worst: 0, steps: 0, drawn: 0, gap: 0, gapCode: 0, sent: 0, text: '', more: '' };
// What went on between two drawn frames, kept for the longest wait of the second: the longest the page itself was
// held up (`stall`: a 4 ms timer that came late), touches and how late the latest came, window resizes, and frames
// the screen asked for that drew nothing. A long wait with no stall is the screen not asking; with one, the page was busy.
// `hands` is the time the game's own pointer and touch handlers took, and `after` the longest the browser kept the page
// once a frame's drawing was handed over (its own drawing work: a message posted at the end of the frame came that late).
const between = { stall: 0, tick: 0, touches: 0, late: 0, resizes: 0, calls: 0, hands: 0, after: 0 };
const gapWas = { ...between };
let watching = false;
const handed = new MessageChannel();
function watch(): void {
  if (watching) return;
  watching = true;
  setInterval(() => {
    const t = performance.now();
    if (dev.timing && between.tick) between.stall = Math.max(between.stall, t - between.tick - 4);
    between.tick = t;
  }, 4);
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel']) {
    window.addEventListener(type, e => {
      if (type !== 'pointermove') between.touches++;
      // some browsers stamp events on another clock: a lateness that makes no sense is left out
      const late = performance.now() - e.timeStamp;
      if (late >= 0 && late < 1000) between.late = Math.max(between.late, late);
    }, { capture: true, passive: true });
  }
  window.addEventListener('resize', () => { between.resizes++; });
  // the game's handlers run between these two: the first listener to hear an event and the last
  let heard = 0;
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    window.addEventListener(type, () => { heard = performance.now(); }, { capture: true, passive: true });
    window.addEventListener(type, () => { if (heard) between.hands += performance.now() - heard; heard = 0; }, { passive: true });
  }
  handed.port1.onmessage = e => { const sent: unknown = e.data; if (typeof sent === 'number') between.after = Math.max(between.after, performance.now() - sent); };
}
function timed(now: number, took: number, steps: number): void {
  // the wait since the frame before: long while the script time stays short means the graphics card is the slow part
  if (timing.drawn && now - timing.drawn > timing.gap) { timing.gap = now - timing.drawn; timing.gapCode = took; Object.assign(gapWas, between); }
  timing.drawn = now;
  between.stall = 0; between.touches = 0; between.late = 0; between.resizes = 0; between.calls = 0; between.hands = 0; between.after = 0;
  timing.frames++; timing.ms += took; timing.worst = Math.max(timing.worst, took); timing.steps = Math.max(timing.steps, steps);
  if (now - timing.since < 1000) return;
  timing.text = `${Math.round(timing.frames * 1000 / (now - timing.since))} fps  ${(timing.ms / timing.frames).toFixed(1)} ms  worst ${timing.worst.toFixed(1)}  gap ${Math.round(timing.gap)} (code ${timing.gapCode.toFixed(0)})  steps ${timing.steps}`;
  timing.more = `in gap: stall ${Math.round(gapWas.stall)}  touches ${gapWas.touches} late ${Math.round(gapWas.late)}  resize ${gapWas.resizes}  calls ${gapWas.calls}  hands ${gapWas.hands.toFixed(1)}  after ${Math.round(gapWas.after)}`;
  // what the stage asked of the graphics card for the last frame (Three.js's own count)
  const gpu = hd.stage?.info;
  if (gpu) { timing.more += `  stage ${gpu.calls} draws ${gpu.triangles} tris ${gpu.textures} tex ${Math.round((gpu.sent - timing.sent) / timing.frames / 1024)} KB sent`; timing.sent = gpu.sent; }
  timing.since = now; timing.frames = 0; timing.ms = 0; timing.worst = 0; timing.gap = 0; timing.steps = 0;
}
function drawTiming(scale: number): void {
  if (!timing.text) return;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.font = uiFont(16); c.textAlign = 'center'; c.textBaseline = 'top';
  const w = c.measureText(timing.text).width + 10;
  c.fillStyle = 'rgba(20, 16, 30, 0.8)'; c.fillRect(view.w / 2 - w / 2, 2, w, 16);
  const w2 = c.measureText(timing.more).width + 10;
  c.fillStyle = 'rgba(20, 16, 30, 0.8)'; c.fillRect(view.w / 2 - w2 / 2, 18, w2, 16);
  c.fillStyle = '#fff'; c.fillText(timing.text, view.w / 2, 3); c.fillText(timing.more, view.w / 2, 19);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}

// Fixed steps: the game advances STEP_HZ times a second however fast the screen refreshes.
const STEP_MS = 1000 / STEP_HZ;
let last = 0, owed = 0;
/**
 * The time since the last frame, as the screen meant it. A screen asks for frames at an even beat (60 a second,
 * or 120, or 30), but the clock reports each a little early or late. Taken as read, a frame that came a hair early
 * owes no step and is not drawn, and the next takes two: a stutter with nothing slow behind it, plainest when
 * something moves fast. So a wait within a millisecond and a half of a whole number of half steps counts as exactly that.
 */
function paced(dt: number): number {
  const half = STEP_MS / 2, n = Math.round(dt / half);
  return n >= 1 && Math.abs(dt - n * half) < 1.5 ? n * half : dt;
}
/** The screen is out of date: nothing has been drawn yet, or the window changed shape, or the browser may have let the canvases go. */
let stale = true;
/** The game has drawn its first frame, and the opening picture of index.html is gone. */
let opened = false;
function frame(now: number): void {
  // after a pause (tab in the background) don't try to catch up on the time missed
  owed += paced(Math.min(100, now - last));
  last = now;
  let stepped = false, steps = 0;
  const began = DEV_TOOLS && dev.timing ? performance.now() : 0;
  if (DEV_TOOLS && dev.timing) { watch(); between.calls++; }
  if (DEV_TOOLS && dev.stageRows !== stageRows) fit();
  if (touchTyping(now) !== typing) { typing = !typing; fit(); }
  while (owed >= STEP_MS - 0.001) {
    // the dev hook can stop the clock and step the game itself (src/dev/hook.ts)
    // the Cheats menu's fast-forward takes several steps for each one owed; a key press counts in the first only
    for (let n = DEV_TOOLS ? dev.speed : 1; n > 0; n--) {
      const stepping = !(DEV_TOOLS && dev.manual);
      if (stepping) getScene()?.update();
      endStep(stepping);
    }
    owed -= STEP_MS;
    stepped = true; steps++;
  }
  // A screen that refreshes faster than the game steps (120 Hz against 60) asks for frames in which nothing has
  // moved: those are not drawn again. With the clock stopped the dev hook steps the game between frames, and a
  // frame is drawn when a call to the hook may have changed something (`dev.redraw`).
  const held = DEV_TOOLS && dev.manual;
  if ((stepped && !held) || stale || (held && dev.redraw)) {
    if (DEV_TOOLS) dev.redraw = false;
    feelStill(held);
    feelFrame(now);
    draw();
    if (!opened) { opened = true; document.getElementById('opening')?.remove(); }
    stale = false;
    if (DEV_TOOLS && dev.timing) { timed(now, performance.now() - began, steps); handed.port2.postMessage(performance.now()); }
  }
  requestAnimationFrame(frame);
}

async function boot(): Promise<void> {
  const pictures = loadImages();
  initInput(canvas);
  initAudio(pictures);
  applyVolumes();
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', () => { if (typing) fit(); });
  // a hidden or closing page is the player leaving: let go of the keys and let the scene save
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); getScene()?.leave?.(); } else stale = true; });
  for (const cv of [canvas, layerCanvas]) cv.addEventListener('contextrestored', () => { stale = true; });
  window.addEventListener('pagehide', () => getScene()?.leave?.());
  installHd(hdCanvas, layer);
  fit();
  await Promise.all([pictures, loadModels(), loadUiFonts()]);
  inkImages(assetData<InkRule>('ink.json'));
  const title = new TitleScene();
  setScene(title);
  if (DEV_TOOLS) { installDevHook(); installLab(); installDevMenus(); }
  // a preview page opens in the snapshot its link or its build names (dev/snapshots.ts): a look that does not
  // save. A link that opens the asset lab has already put the lab on screen, and keeps it
  const opening = DEV_TOOLS && getScene() === title ? openingWorld(location.hash) : null;
  if (opening) setScene(new PlayScene(opening, { keep: false }));
  canvas.focus();
  last = performance.now();
  requestAnimationFrame(frame);
}
void boot();
