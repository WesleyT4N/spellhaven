// One scene being filmed, inside the game's page: its clock, the game's hook, the camera over the game's picture,
// and the paper labels, rings and keys drawn on top. Everything a label says is read from the game as it runs.
import type { DevHook } from '../../src/dev/hook';
import type { GameEvent } from '../../src/game/events';
import type { Intent } from '../../src/game/intent';
import { STEP_HZ } from '../../src/game/clock';
import { elementById } from '../../src/guards';
import { must } from '../../src/must';
import type { Word } from './section';

export const W = 1280, H = 720, FPS = 30;
const INK = '#2a2230', CREAM = '#fff6e6', GOLD = '#ffe37a', WOOD = '#a8642f', MUTED = '#8a7560';
export const COLORS = { ink: INK, cream: CREAM, gold: GOLD, wood: WOOD, muted: MUTED, hp: '#c8352f', mana: '#2f6fc0', good: '#2f8a4a', night: '#1d1a2b' } as const;

export interface Point { x: number; y: number }
export interface SoundCue { t: number; path: string }

/** 0 before `from`, 1 after `from + over`, eased between. */
export function ease(t: number, from: number, over = 0.35): number {
  const k = Math.max(0, Math.min(1, (t - from) / over));
  return k * k * (3 - 2 * k);
}
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

export class Shot {
  /** Seconds into the scene. */
  t = 0;
  /** The frame's number in the scene. */
  frame = 0;
  /** Steps the game has taken in this scene. */
  steps = 0;
  /** The events of the scene so far, and when each came. */
  events: Array<{ t: number; e: GameEvent }> = [];
  /** The sounds the game asked for, and when. */
  sounds: SoundCue[] = [];
  /** The camera over the game's picture: how close, and the point of the picture in the middle. */
  cam = { zoom: 1, x: W / 2, y: H / 2 };
  /** The pictures of other pages the scene asked for, by name. */
  readonly screens = new Map<string, HTMLImageElement>();
  private owed = 0;
  private heard = new Set<unknown>();
  private readonly hd = elementById('hd', HTMLCanvasElement);
  private readonly hudCanvas = elementById('game', HTMLCanvasElement);

  constructor(readonly c: CanvasRenderingContext2D, readonly hook: DevHook, readonly secs: number, private readonly words: readonly Word[],
    /** The only frames that will be looked at, or null for all of them. */
    private readonly only: readonly number[] | null) {}

  /** Whether a frame will be drawn at all. */
  wanted(frame: number): boolean { return !this.only || this.only.includes(frame); }

  get world(): DevHook['world'] { return this.hook.world; }

  /** When the narrator begins a word (its nth time in the line), in seconds. Throws if the line does not say it. */
  at(word: string, nth = 1): number {
    const plain = (w: string): string => w.toLowerCase().replace(/[^a-z']/g, '');
    return must(this.words.filter(w => plain(w.text) === word.toLowerCase())[nth - 1], `the word "${word}" in the line`).start;
  }

  /** Put the game somewhere else: a fresh plain world, and a dev script on it. */
  stand(script: string): void {
    this.hook.reset(1);
    if (script) this.hook.run(script);
    this.skipSounds();
  }

  /** Run the game for one frame of film at a speed (1 is the game's own), asking `keys` for each step's presses. */
  run(speed = 1, keys: (step: number) => Partial<Intent> = () => ({})): void {
    this.owed += speed * STEP_HZ / FPS;
    for (; this.owed >= 0.999; this.owed--) {
      for (const e of this.hook.step(1, keys(this.steps))) this.events.push({ t: this.t, e });
      this.steps++;
      for (const entry of this.hook.audio().log) {
        if (this.heard.has(entry)) continue;
        this.heard.add(entry);
        if (entry.kind === 'sfx') this.sounds.push({ t: this.t, path: entry.path });
      }
    }
  }
  private skipSounds(): void { for (const entry of this.hook.audio().log) this.heard.add(entry); }

  /** Where a point `h` pixels above a spot of the map is in the frame. */
  spot(x: number, y: number, h = 0): Point {
    const p = this.hook.spot(x, y, h), k = H / this.hook.screen().h, { zoom, x: cx, y: cy } = this.cam;
    return { x: (p.x * k - cx) * zoom + W / 2, y: (p.y * k - cy) * zoom + H / 2 };
  }
  /** Bring the camera closer, onto a spot of the map, as far as the picture's edges let it. */
  look(x: number, y: number, h: number, zoom: number): void {
    const k = H / this.hook.screen().h, p = this.hook.spot(x, y, h), hw = W / 2 / zoom, hh = H / 2 / zoom;
    this.cam = { zoom, x: Math.max(hw, Math.min(W - hw, p.x * k)), y: Math.max(hh, Math.min(H - hh, p.y * k)) };
  }

  /** The game's picture as it stands, with its own HUD as strongly as `hud` says (0 leaves it off). */
  picture(hud = 0, c = this.c, x = 0, y = 0, w = W, h = H): void {
    const { zoom, x: cx, y: cy } = this.cam, sw = w / zoom, sh = h / zoom;
    c.imageSmoothingEnabled = true;
    const k = this.hd.width / W;
    c.drawImage(this.hd, (cx - sw / 2) * k, (cy - sh / 2) * k, sw * k, sh * k, x, y, w, h);
    if (hud <= 0) return;
    const g = this.hudCanvas.width / W;
    c.globalAlpha = hud;
    c.drawImage(this.hudCanvas, (cx - sw / 2) * g, (cy - sh / 2) * g, sw * g, sh * g, x, y, w, h);
    c.globalAlpha = 1;
  }

  /** The whole of the game's picture, small, with the HUD over it if asked. */
  whole(x: number, y: number, w: number, h: number, hud = false): void {
    this.c.drawImage(this.hd, x, y, w, h);
    if (hud) this.c.drawImage(this.hudCanvas, x, y, w, h);
  }

  /** One of the scene's pictures of another page, in a box of the frame: all of it, or the part of it given (in its own pixels). */
  screen(name: string, x = 0, y = 0, w = W, h = H, part?: { x: number; y: number; w: number; h: number }): void {
    const img = must(this.screens.get(name), `the picture "${name}"`), p = part ?? { x: 0, y: 0, w: img.width, h: img.height };
    this.c.imageSmoothingEnabled = true;
    this.c.drawImage(img, p.x, p.y, p.w, p.h, x, y, w, h);
  }

  // ---- what is drawn over the game ----

  font(size: number, title = false): void { this.c.font = title ? `${size * 1.12}px "Jersey 25", monospace` : `${size * 1.22}px "Jersey 15", monospace`; }
  text(text: string, x: number, y: number, o: { size?: number; color?: string; align?: CanvasTextAlign; title?: boolean } = {}): void {
    this.font(o.size ?? 26, o.title);
    this.c.textAlign = o.align ?? 'left'; this.c.textBaseline = 'middle';
    this.c.fillStyle = o.color ?? INK;
    this.c.fillText(text, x, y);
  }
  width(text: string, size = 26, title = false): number { this.font(size, title); return this.c.measureText(text).width; }

  /** A sheet of paper with a thin outline and stepped corners, as the villagers' message boxes have. */
  paper(x: number, y: number, w: number, h: number, fill: string = CREAM, edge: string = INK): void {
    const c = this.c, s = 4;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    c.fillStyle = 'rgba(20, 14, 30, 0.28)'; c.fillRect(x + s, y + s * 2, w, h);
    c.fillStyle = edge; c.fillRect(x + s, y, w - s * 2, h); c.fillRect(x, y + s, w, h - s * 2);
    c.fillStyle = fill; c.fillRect(x + s, y + s, w - s * 2, h - s * 2);
  }

  /** A label pinned to a point by a line: a name, and rows of what the World holds there. `k` grows it in, 0 to 1. */
  tag(at: Point, box: Point, name: string, rows: ReadonlyArray<{ text: string; lit?: boolean }>, k: number): void {
    if (k <= 0) return;
    const c = this.c, wide = Math.max(this.width(name, 28, true), ...rows.map(r => this.width(r.text, 26))) + 36, high = 50 + rows.length * 34;
    c.save(); c.globalAlpha = k;
    const foot = { x: Math.max(box.x + 16, Math.min(box.x + wide - 16, at.x)), y: at.y > box.y + high / 2 ? box.y + high : box.y };
    for (const [colour, w] of [[INK, 8], [CREAM, 4]] as const) { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(foot.x, foot.y); c.lineTo(mix(foot.x, at.x, k), mix(foot.y, at.y, k)); c.stroke(); }
    this.paper(box.x, box.y + (1 - k) * 12, wide, high);
    this.text(name, box.x + 18, box.y + 28 + (1 - k) * 12, { size: 28, title: true });
    rows.forEach((r, i) => {
      const y = box.y + 62 + i * 34 + (1 - k) * 12;
      if (r.lit) { c.fillStyle = GOLD; c.fillRect(box.x + 10, y - 16, wide - 20, 32); }
      this.text(r.text, box.x + 18, y);
    });
    c.restore();
  }

  /** A ring round something in the picture, `k` 0 to 1: it closes in on it. */
  ring(at: Point, r: number, k: number, colour: string = GOLD): void {
    if (k <= 0) return;
    const c = this.c, R = r * mix(1.6, 1, k);
    c.save(); c.globalAlpha = k;
    for (const [s, w] of [[INK, 11], [colour, 6]] as const) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.ellipse(at.x, at.y, R, R * 0.92, 0, 0, Math.PI * 2); c.stroke(); }
    c.restore();
  }

  /** A key of the keyboard, pushed down while it is held. */
  key(label: string, x: number, y: number, down: boolean, size = 46): void {
    const w = Math.max(size, this.width(label, 26) + 24), dy = down ? 5 : 0, c = this.c;
    c.fillStyle = INK; c.fillRect(x, y + 4, w, size + 4);
    c.fillStyle = down ? GOLD : CREAM; c.fillRect(x + 4, y + 4 + dy, w - 8, size - 8);
    this.text(label, x + w / 2, y + size / 2 + dy, { align: 'center' });
  }

  /** An arrow from left to right. */
  arrow(x: number, y: number, len: number, k = 1): void {
    if (k <= 0) return;
    const c = this.c, e = x + len * k;
    c.save(); c.globalAlpha = k;
    for (const [s, w] of [[INK, 14], [CREAM, 7]] as const) {
      c.strokeStyle = s; c.lineWidth = w; c.beginPath();
      c.moveTo(x, y); c.lineTo(e, y); c.moveTo(e - 14, y - 13); c.lineTo(e, y); c.lineTo(e - 14, y + 13); c.stroke();
    }
    c.restore();
  }
}
