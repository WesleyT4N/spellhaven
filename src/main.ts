import './assetUrls';
import { assetData, inkImages, loadFont, loadImages } from './engine/assets';
import type { InkRule } from './engine/ink';
import { initAudio } from './engine/audio';
import { H, setView, view } from './engine/gfx';
import { endStep, initInput, releaseAll } from './engine/input';
import { dev, installDevHook } from './dev/hook';
import { installDevMenus } from './dev/devMenus';
import { installLab } from './dev/lab';
import { DEV_TOOLS } from './flags';
import { STEP_HZ } from './game/clock';
import { getScene, setScene } from './scenes/scene';
import { applyVolumes } from './scenes/sound';
import { feelFrame } from './scenes/menuFeel';
import { TitleScene } from './scenes/title';
import { hd, installHd } from './scenes/hdView';

// The game draws at its own small resolution (384 game pixels tall) on an offscreen layer, which is then scaled
// up to the window with no smoothing so the pixel art stays crisp. Text is drawn afterwards straight onto the
// screen, so it is sharp at any zoom.
const canvas = document.getElementById('game') as HTMLCanvasElement;
const c = canvas.getContext('2d')!;
const layerCanvas = document.createElement('canvas');
const layer = layerCanvas.getContext('2d')!;
/** The HD stage's canvas lies under the game's: where a scene shows its world on the stage, the game's canvas is left clear. */
const hdCanvas = document.getElementById('hd') as HTMLCanvasElement;

/** Screen pixels per game pixel. */
let scale = 1;

// The screen takes the window's shape (between 4:3 and 21:9) and shows more of the town instead of black bars.
function fit(): void {
  const vw = window.innerWidth, vh = window.innerHeight;
  setView(vw / vh);
  if (layerCanvas.width !== view.w || layerCanvas.height !== H) {
    layerCanvas.width = view.w; layerCanvas.height = H;
  }
  const s = Math.min(vw / view.w, vh / H);
  const cw = Math.floor(view.w * s), ch = Math.floor(H * s);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  const dpr = window.devicePixelRatio || 1;
  const backW = Math.max(1, Math.round(cw * dpr)), backH = Math.max(1, Math.round(ch * dpr));
  if (canvas.width !== backW || canvas.height !== backH) { canvas.width = backW; canvas.height = backH; }
  scale = canvas.width / view.w;
  // the HD stage draws at the screen's own resolution, up to a limit
  const k = Math.min(1, 1600 / backH);
  const hw = Math.max(1, Math.round(backW * k)), hh = Math.max(1, Math.round(backH * k));
  if (hdCanvas.width !== hw || hdCanvas.height !== hh) { hdCanvas.width = hw; hdCanvas.height = hh; }
  stale = true; // resizing a canvas wipes it
}

function draw(): void {
  const scene = getScene();
  if (!scene) return;
  layer.imageSmoothingEnabled = false;
  layer.fillStyle = '#000';
  layer.fillRect(0, 0, view.w, H);
  hd.drew = false;
  scene.draw(layer);
  hdCanvas.style.visibility = hd.drew ? 'visible' : 'hidden';
  c.imageSmoothingEnabled = false; // resizing a canvas resets its context
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(layerCanvas, 0, 0, canvas.width, canvas.height);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  scene.drawText?.(c, scale);
}

// Fixed steps: the game advances STEP_HZ times a second however fast the screen refreshes.
const STEP_MS = 1000 / STEP_HZ;
let last = 0, owed = 0;
/** The screen is out of date: nothing has been drawn yet, or the window changed shape. */
let stale = true;
function frame(now: number): void {
  // after a pause (tab in the background) don't try to catch up on the time missed
  owed += Math.min(100, now - last);
  last = now;
  let stepped = false;
  while (owed >= STEP_MS) {
    // the dev hook can stop the clock and step the game itself (src/dev/hook.ts)
    // the Cheats menu's fast-forward takes several steps for each one owed; a key press counts in the first only
    for (let n = DEV_TOOLS ? dev.speed : 1; n > 0; n--) {
      if (!(DEV_TOOLS && dev.manual)) getScene()?.update();
      endStep();
    }
    owed -= STEP_MS;
    stepped = true;
  }
  // A screen that refreshes faster than the game steps (120 Hz against 60) asks for frames in which nothing has
  // moved: those are not drawn again. With the clock stopped the dev hook steps the game between frames, so
  // every frame is drawn.
  if (stepped || stale || (DEV_TOOLS && dev.manual)) {
    feelFrame(now);
    draw();
    stale = false;
  }
  requestAnimationFrame(frame);
}

async function boot(): Promise<void> {
  initInput(canvas);
  initAudio();
  applyVolumes();
  window.addEventListener('resize', fit);
  // a hidden or closing page is the player leaving: let go of the keys and let the scene save
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); getScene()?.leave?.(); } });
  window.addEventListener('pagehide', () => getScene()?.leave?.());
  installHd(hdCanvas, layer);
  fit();
  await Promise.all([loadImages(), loadFont('Jersey 10', 'ui/fonts/Jersey10-Regular.ttf')]);
  inkImages(assetData<InkRule>('ink.json'));
  setScene(new TitleScene());
  if (DEV_TOOLS) { installDevHook(); installLab(); installDevMenus(); }
  canvas.focus();
  last = performance.now();
  requestAnimationFrame(frame);
}
void boot();
