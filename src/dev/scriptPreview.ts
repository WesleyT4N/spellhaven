// The script editor's previews: an entry of the script shown the way the game shows it. This is the game's own
// screens (the talk box, the story card, the quest tracker, the request board and the quest log, the grimoire, the naming
// screen, the end-of-week page) drawn on a small copy of the game's canvas, over a still picture of the town or
// the tower, with the words the editor holds right now instead of the ones in script/script.json.
//
// It is bundled into the editor page by `npm run build:editor` (vite.editor.config.ts) and hands the page one
// object, `window.spellhavenPreview` (announced by a 'spellhaven-preview' event). The page tells it every entry's
// lines (`set`), and asks a stage to show one entry (`stage(canvas).show(id)`). Nothing here is part of the game.
//
// Only the art those screens need is packed in: the UI kit, the font, the story marker and the villagers'
// standing frames. A scene that would need more (the world itself) stands on a picture instead; the pictures are
// script/editor/backdrop-*.png, made by scripts/editorshots.ts.
import raw from '../../script/script.json';
import townUrl from '../../script/editor/backdrop-town.png?url';
import towerUrl from '../../script/editor/backdrop-tower.png?url';
import { assetData, inkImages, loadImages, registerAssetData, registerAssets } from '../engine/assets';
import { H, setView, view, type Ctx } from '../engine/gfx';
import type { InkRule } from '../engine/ink';
import { STEP_HZ } from '../game/clock';
import { ASKED, REQUESTS, requestRow } from '../game/data/requests';
import { deedRow, isDeedId, type DeedId } from '../game/data/deeds';
import { SPELLS } from '../game/data/spells';
import { beatRow, LESSONS, TOWN_NAMES } from '../game/data/story';
import { VILLAGERS } from '../game/data/villagers';
import type { GameEvent } from '../game/events';
import { newsLine, type Happening } from '../game/memory';
import { leaves } from '../game/requests';
import { featurePreview } from '../features/tools';
import { FEATURE_SPEAKERS } from '../features/views';
import { fill, withTown } from '../game/script';
import { HEART_POINTS } from '../game/villagers';
import { newGame, type World } from '../game/world';
import { NO_UI, type UiInput } from '../scenes/controls';
import { CutsceneOverlay, MemoryOverlay } from '../scenes/overlays/cutscene';
import { DaySummaryOverlay } from '../scenes/overlays/daySummary';
import { GrimoireOverlay } from '../scenes/overlays/grimoire';
import { NameOverlay } from '../scenes/overlays/naming';
import type { Overlay } from '../scenes/overlays/overlay';
import { BoardOverlay } from '../scenes/overlays/board';
import { QuestLogOverlay } from '../scenes/overlays/requests';
import { TalkOverlay } from '../scenes/overlays/talk';
import { WeekSummaryOverlay } from '../scenes/overlays/weekSummary';
import { talkTag } from '../scenes/requestText';
import { loadUiFonts, setTextPixels } from '../scenes/ui';
import { drawQuest, drawQuestText } from '../scenes/questView';
import { drawToasts } from '../scenes/toasts';
import { storySpeaker } from './scriptCatalogue';
import { must } from '../must';

registerAssets(import.meta.glob<string>(['../../assets/ui/{kit,story}/*.png', '../../assets/ui/fonts/*.ttf', '../../assets/villagers/*/idle.png', '../../assets/characters/last-mage/wait.png', '../../assets/monsters/mage-queen/idle.png', '../../assets/props/{sela,orrin,bathhouse,waygate,stone-inn,stone-smithy,stone-farmhouse,stone-cottage}.png'], { query: '?url', import: 'default', eager: true }));
registerAssetData(import.meta.glob(['../../assets/ui/kit.json', '../../assets/characters/last-mage/last-mage.json', '../../assets/ink.json'], { import: 'default', eager: true }));

/** The preview's copy of the script: the same object the game's `line()` reads, so writing here changes what the screens say. */
const SCRIPT: Record<string, string[]> = raw;

// --- what the page tells it ---------------------------------------------------------------------------------

/** The town's name the page asked for, or '' for the first of the names the naming screen offers (as they stand now). */
let asked = '';
/** The town's name wherever a previewed line says `{town}`. */
const townNow = (): string => asked || TOWN_NAMES[0] || 'Spellhaven';
/** The mage's name wherever a previewed line says `{name}`: the script's `names.mage` (as it stands now). */
const mageNow = (): string => SCRIPT['names.mage']?.[0] || 'Wyll';
/** A previewed line with the town's name and the mage's in it. */
const named = (text: string): string => fill(text, { town: townNow(), name: mageNow() });

/**
 * Take an entry's lines as the editor holds them now. The screens read some words from tables built when the game
 * loads (a request's title, a spell's hint, a beat's goal), so those are written into the tables too.
 */
function setEntry(id: string, lines: readonly string[]): void {
  SCRIPT[id] = lines.length ? [...lines] : [''];
  const [family, key = '', part] = id.split('.'), first = lines[0] ?? '';
  if (id === 'names.town') {
    const names = lines.filter(n => n.trim());
    TOWN_NAMES.splice(0, TOWN_NAMES.length, ...(names.length ? names : ['']));
  } else if (family === 'beat' && (part === 'ask' || part === 'told')) {
    const row = LESSONS.find(l => l.beat === key);
    if (row) row[part] = first;
  }
  else if (family === 'beat') {
    const row = beatRow(key);
    if (!row) return;
    if (part === 'goal') row.goal = first;
    else if (part === 'hint' || part === 'touch') { if (first) row[part] = first; else delete row[part]; }
  } else if (family === 'request') {
    const row = requestRow(key);
    if (!row) return;
    if (part === 'title') row.title = first;
    else if (part === 'note') row.text = first;
    else if (part === 'ask' || part === 'remind' || part === 'thanks') row[part] = first;
    else if (part === 'spoiled' && row.spoil) row.spoil.line = first;
  } else if (family === 'asked') {
    for (const row of ASKED) if (row.because?.words === key) { if (part === 'title') row.title = first; else if (part === 'note') row.text = first; }
  } else if (family === 'spell') {
    const row = SPELLS.find(s => s.id === key);
    if (row && part === 'hint') row.hint = first;
  }
}

// --- scenes: what to put on the stage for an entry -----------------------------------------------------------

/** One thing on the stage after another: a screen of the game's, or words drawn straight on the picture. */
interface Part {
  overlay?: Overlay;
  /** Words drawn sharp on the picture, under the overlay's own. */
  text?(c: Ctx): void;
  /** How long it stays when no overlay is there to close it. Left out, it stays. */
  steps?: number;
}
interface Scene {
  /** What the screens stand on. 'none' is nothing at all: the page shows through. */
  backdrop: 'town' | 'tower' | 'black' | 'none';
  /** The part of the game's screen to show, in game pixels. Left out, all of it. */
  crop?: Box;
  /** The parts in order; after the last comes the first again. `quick` asks for the words at once (somebody is typing them). */
  parts: Array<(quick: boolean) => Part>;
  /** The part to begin with. */
  start?: number;
}
export interface ShowOptions {
  /** Which of the entry's lines is being worked on (0 for the first). */
  line?: number;
  /** Show the touch-screen form of a goal's hint. */
  touch?: boolean;
  /** Skip the typing and the fades: the words are being edited and should just be there. */
  quick?: boolean;
}

interface Box { x: number; y: number; w: number; h: number }
/** Where the talk box sits on the 640 by 384 screen (TalkOverlay's box and its shadow, with two pixels to spare): a talk is shown as the box alone. */
const TALK_BOX: Box = { x: 58, y: 282, w: 526, h: 98 };
const TALK = { backdrop: 'none', crop: TALK_BOX } as const;

const press = (): UiInput => ({ ...NO_UI, confirm: true });

/** A world to show things in: a new game with the town named and a little friendship made. */
function sample(): World {
  const world = newGame(1);
  world.story.town = townNow();
  world.story.mage = mageNow();
  world.story.named = true;
  VILLAGERS.forEach((v, i) => { const rec = must(world.villagers.byId[v.id], `the record of ${v.id}`); rec.met = true; rec.friendship = HEART_POINTS * ((i % 3) + 1); });
  return world;
}

function talk(villager: string, pages: string[], tag: string | undefined, quick: boolean): Part {
  const said = pages.map(named);
  const overlay = new TalkOverlay(sample(), villager, said[0] ?? '', tag, said.slice(1));
  // one press finishes the typing; with nothing to type it would turn the page instead
  if (quick && said[0]) overlay.update(press());
  return { overlay };
}

/** A cutscene's shots mean nothing here, on a still picture. */
const NOWHERE = [{ x: 0, y: 0, zoom: 1, pitch: 36, turn: 0 }];

/** One line of a cutscene in its frame. `quick` lets it finish coming in. */
function card(line: string, quick: boolean): Part {
  const overlay = new CutsceneOverlay({ cut: null }, { lines: [named(line)], shots: NOWHERE, opens: 'here' });
  if (quick) for (let i = 0; i < 45; i++) overlay.update(NO_UI);
  return { overlay };
}

const toast = (text: string): Part => ({ text: c => drawToasts(c, [{ text, t: 0 }], 56), steps: 3 * STEP_HZ });

/** A world where one request is open, and taken if `taken`; on the board it sits among the day's other notes. */
function requestWorld(id: string, taken: boolean): World {
  const world = sample(), row = must(requestRow(id), `the request ${id}`);
  world.time.day = Math.max(1, row.day);
  world.requests.byId = {};
  for (const r of new Set([...REQUESTS, row])) {
    if (r.id !== id && !(r.source === 'board' && r.day === row.day && !taken)) continue;
    world.requests.byId[r.id] = { status: 'open', taken: r.id === id && taken, counts: leaves(r.goal).map(() => 0), opened: row.day, ended: 0, thanked: false };
  }
  return world;
}

function weekWorld(lost: boolean): World {
  const world = sample();
  world.time.day = 8;
  world.story.tally = { monsters: 14, gold: 310 };
  world.spells.known = SPELLS.slice(0, 5).map(s => s.id);
  REQUESTS.slice(0, 7).forEach(r => { world.requests.byId[r.id] = { status: 'done', taken: true, counts: [], opened: r.day, ended: r.day, thanked: true }; });
  if (lost) must(world.villagers.byId[must(VILLAGERS[VILLAGERS.length - 1], 'a villager').id], 'the last villager\'s record').dead = true;
  return world;
}

/** Something to remember of a kind, three times over, for its lines to be about; and how one who was told of it knows it. */
function sampleDeed(deed: DeedId, about?: string): Happening {
  const kind = deedRow(deed).about;
  return { id: 1, deed, about: about ?? (kind === 'monster' ? 'bramble-imp' : kind === 'villager' ? 'tobin' : ''), day: 1, minutes: 0, area: 'town', x: 0, y: 0, count: 3 };
}
const HEARD = { from: 'fen', hops: 1 };

/** The scene for an entry of the script, or null when there is nothing to show for it. */
function sceneFor(id: string, o: ShowOptions): Scene | null {
  const lines = SCRIPT[id] ?? [], [family, key = '', part] = id.split('.'), at = Math.min(o.line ?? 0, Math.max(0, lines.length - 1));

  if (family === 'card') return { backdrop: /^(opening|scout|dusk)/.test(key) ? 'town' : 'tower', parts: (lines.length ? lines : ['']).map(l => (quick: boolean) => card(l, quick)), start: at };

  const teller = family === 'memory' ? 'last-mage' : family === 'queen' ? 'mage-queen' : null;
  if (teller) {
    // her lines beside her face, as they type out; she herself is the play scene's to draw
    const line = lines[at] ?? '', who = must(FEATURE_SPEAKERS[teller], `the name and portrait of ${teller}`);
    return { backdrop: 'tower', parts: [quick => {
      const overlay = new MemoryOverlay({ cut: null }, { x: 0, y: 0, lines: [line], speaker: teller, draw: () => {}, ...who }, NOWHERE);
      while (!overlay.saying) overlay.update(NO_UI);
      if (quick) { overlay.update(press()); for (let i = 0; i < 25; i++) overlay.update(NO_UI); }
      return { overlay };
    }] };
  }

  if (family === 'story') {
    const who = storySpeaker(key);
    if (!who) return null;
    // a speech is pages of one talk: begin on the page being written, and from the top when it comes round again
    let begin = at;
    return { ...TALK, parts: [quick => { const part = talk(who, lines.slice(begin), undefined, quick); begin = 0; return part; }] };
  }

  if (family === 'villager') {
    // by day a villager says one line a talk and goes round them; the rest are a single line
    return { ...TALK, parts: (lines.length ? lines : ['']).map(l => (quick: boolean) => talk(key, [l], undefined, quick)), start: at };
  }

  // what villagers remember, told with somebody's name and a number in it
  if (family === 'gossip' || family === 'news') {
    const h = isDeedId(key) ? sampleDeed(key) : null, who = family === 'news' ? part ?? '' : 'wick';
    if (!h) return null;
    return { ...TALK, parts: (lines.length ? lines : ['']).map(l => (quick: boolean) => talk(who, [newsLine(l, h, HEARD)], undefined, quick)), start: at };
  }
  if (family === 'asked') {
    const row = ASKED.find(r => (r.because?.words ?? r.id) === key);
    if (!row?.because) return null;
    if (part === 'title' || part === 'note') return { backdrop: 'town', parts: [() => ({ overlay: new QuestLogOverlay(requestWorld(row.id, true)) })] };
    const h = sampleDeed(row.because.deed, row.because.about);
    return { ...TALK, parts: [quick => talk(row.from, [newsLine(lines[0] ?? '', h, HEARD)], talkTag(part === 'heard' ? 'ask' : part === 'ask' || part === 'remind' ? part : 'thanks', row.title), quick)] };
  }

  if (family === 'request') {
    const row = requestRow(key);
    if (!row) return null;
    if (part === 'ask' || part === 'remind' || part === 'thanks' || part === 'spoiled') {
      return { ...TALK, parts: [quick => talk(row.from, [lines[0] ?? ''], talkTag(part === 'spoiled' ? 'sorry' : part, row.title), quick)] };
    }
    if (part !== 'hint' && row.source === 'board') {
      return { backdrop: 'town', parts: [() => {
        const world = requestWorld(key, false), overlay = new BoardOverlay(world, () => undefined);
        overlay.selected = Math.max(0, REQUESTS.filter(r => world.requests.byId[r.id]).indexOf(row));
        return { overlay };
      }] };
    }
    return { backdrop: 'town', parts: [() => ({ overlay: new QuestLogOverlay(requestWorld(key, true)) })] };
  }

  if (family === 'spell') {
    return { backdrop: 'tower', parts: [() => {
      const world = sample();
      world.spells.known = SPELLS.filter(s => s.id !== key).slice(0, 2).map(s => s.id);
      world.spells.hinted = [key];
      return { overlay: new GrimoireOverlay(world) };
    }] };
  }

  if (family === 'beat') {
    const world = sample();
    world.story.guided = true;
    world.story.beat = key;
    if (key === 'meet') VILLAGERS.slice(2).forEach(v => { must(world.villagers.byId[v.id], `the record of ${v.id}`).met = false; });
    const lesson = LESSONS.find(l => l.beat === key);
    if (lesson) {
      const st = world.requests.byId[lesson.request];
      if (st) { st.taken = part !== 'ask'; if (part === 'told') st.status = 'done'; }
    }
    const touch = o.touch === true || part === 'touch';
    // the goal is the quest tracker's line; how to do it is in the quest log, under the goal
    if (part === 'hint' || part === 'touch') return { backdrop: 'town', parts: [() => ({ overlay: new QuestLogOverlay(world, undefined, touch) })] };
    return { backdrop: 'town', parts: [() => ({ text: c => { c.imageSmoothingEnabled = false; drawQuest(c, world); drawQuestText(c, world); } })] };
  }

  if (id === 'names.mage' || id.startsWith('screen.mage.')) {
    return { backdrop: 'town', parts: [() => ({ overlay: new NameOverlay('mage', () => undefined) })] };
  }
  if (id === 'names.town' || id.startsWith('screen.name.')) {
    let picked = townNow();
    return { backdrop: 'town', parts: [
      () => {
        const overlay = new NameOverlay('town', name => { picked = name; });
        // the name being written is the one on show
        if (id === 'names.town' && at > 0) overlay.update({ ...NO_UI, keys: Array.from({ length: Math.min(at, TOWN_NAMES.length - 1) }, () => 'ArrowRight') });
        return { overlay };
      },
      () => toast(withTown(SCRIPT['toast.named']?.[0] ?? '', picked)),
    ] };
  }
  // a feature's own (src/features/): on a screen of its own, or a line on the picture
  const own = featurePreview(id);
  if (own === 'page') return { backdrop: 'town', parts: (lines.length ? lines : ['']).map(l => (quick: boolean) => card(l, quick)), start: at };
  if (own !== null && typeof own === 'object') {
    const box = lines.every((_, i) => own.by(i) !== null) ? TALK : { backdrop: 'town' as const };
    return { ...box, parts: (lines.length ? lines : ['']).map((l, i) => (quick: boolean) => { const by = own.by(i); return by === null ? card(l, quick) : talk(by, [l], undefined, quick); }), start: at };
  }
  if (own) return { backdrop: 'town', parts: [() => own === 'toast' ? toast(lines[0] ?? '') : { overlay: own() }] };
  if (id.startsWith('garden.')) return { backdrop: 'town', parts: [() => toast(lines[0] ?? '')] };
  if (id === 'toast.named') return { backdrop: 'town', parts: [() => toast(withTown(lines[0] ?? '', townNow()))] };

  if (id === 'screen.week.open') {
    const ended: Extract<GameEvent, { type: 'day-ended' }> = { type: 'day-ended', day: 7, reason: 'defended', minutes: 40, gold: 150, xp: 60 };
    const night: Extract<GameEvent, { type: 'night-ended' }> = { type: 'night-ended', day: 7, result: 'won', killed: 12, innHp: 520, reward: { gold: 150, xp: 60 }, lostGold: 0, hurt: [], died: [] };
    // the page waits a moment before it can be closed; when typing, let that pass at once
    return { backdrop: 'black', parts: [quick => {
      const overlay = new DaySummaryOverlay(ended, weekWorld(false), night, lines[0] ?? '');
      if (quick) for (let i = 0; i < 40; i++) overlay.update(NO_UI);
      return { overlay };
    }] };
  }
  if (id.startsWith('screen.week.') || id === 'week.won' || id === 'week.lost') {
    const lost = id === 'week.lost', died = id === 'screen.week.heartsLost';
    return { backdrop: 'black', parts: [() => ({ overlay: new WeekSummaryOverlay(weekWorld(died), 1, !lost) })] };
  }
  return null;
}

// --- stages: canvases that play a scene ----------------------------------------------------------------------

/** Steps of bare picture between one part and the next. */
const GAP = 40;
const backdrops: Record<string, HTMLImageElement> = {};
const layerCanvas = document.createElement('canvas');
const stages = new Set<Stage>();

class Stage {
  private id = '';
  private opts: ShowOptions = {};
  private scene: Scene | null = null;
  private index = 0;
  private part: Part | null = null;
  private t = 0;
  private gap = 0;
  private on = false;
  /** Input waiting for the next step: a click, in game pixels, and the keys pressed. */
  private tap: { x: number; y: number } | null = null;
  private keys: string[] = [];
  private broken = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointerdown', e => {
      const r = canvas.getBoundingClientRect();
      const b = this.box();
      if (r.width > 0) this.tap = { x: b.x + (e.clientX - r.left) / r.width * b.w, y: b.y + (e.clientY - r.top) / r.height * b.h };
    });
    canvas.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab' || e.code === 'Escape') return;
      this.keys.push(e.code);
      // the keys the game reads would otherwise scroll the page or go back
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace' || e.code === 'Quote' || e.code === 'Enter') e.preventDefault();
    });
    stages.add(this);
  }

  /** What is on the stage: an entry id, or '' for nothing. */
  get showing(): string { return this.id; }

  /** The part of the game's screen on show. */
  private box(): Box { return this.scene?.crop ?? { x: 0, y: 0, w: view.w, h: H }; }

  /**
   * Put an entry on the stage. Returns the shape of its picture in game pixels, for the page to size the canvas
   * to (a talk is only as big as the talk box), or null when there is nothing to show for it.
   */
  show(id: string, o: ShowOptions = {}): { w: number; h: number } | null {
    this.id = id; this.opts = { ...o }; this.broken = false;
    try { this.scene = sceneFor(id, o); } catch (err) { this.fail(err); }
    this.begin(this.scene?.start ?? 0, o.quick === true);
    if (!this.scene) return null;
    const b = this.box();
    return { w: b.w, h: b.h };
  }

  /** Play what is showing again from the start, as the game plays it. */
  replay(): void { if (this.id) this.show(this.id, { ...this.opts, quick: false }); }

  /** Start or stop drawing. A stage that is off screen should be asleep; asleep, it gives its picture's memory back. */
  awake(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    if (!on) { this.canvas.width = 0; this.canvas.height = 0; }
    wake();
  }
  get isAwake(): boolean { return this.on; }

  /** Stop for good. */
  close(): void { this.on = false; stages.delete(this); }

  private fail(err: unknown): void { this.broken = true; this.scene = null; this.part = null; console.warn(`preview of "${this.id}" failed`, err); }

  private begin(index: number, quick: boolean): void {
    this.t = 0; this.gap = 0; this.part = null;
    if (!this.scene) return;
    this.index = index % this.scene.parts.length;
    try { this.part = must(this.scene.parts[this.index], 'a part of the scene')(quick); } catch (err) { this.fail(err); }
  }

  step(): void {
    const tap = this.tap, keys = this.keys;
    this.tap = null; this.keys = [];
    if (!this.scene || this.broken) return;
    if (this.gap > 0) { if (--this.gap === 0) this.begin(this.index + 1, false); return; }
    const part = this.part;
    if (!part) return;
    const has = (...codes: string[]): boolean => codes.some(k => keys.includes(k));
    const ui: UiInput = {
      up: has('ArrowUp', 'KeyW'), down: has('ArrowDown', 'KeyS'), left: has('ArrowLeft', 'KeyA'), right: has('ArrowRight', 'KeyD'),
      confirm: has('Enter', 'Space', 'KeyJ', 'KeyE'), cancel: false, tap, keys,
    };
    try {
      this.t++;
      if (part.overlay ? part.overlay.update(ui) === 'close' : part.steps !== undefined && this.t >= part.steps) { this.part = null; this.gap = GAP; }
    } catch (err) { this.fail(err); }
  }

  draw(layer: Ctx): void {
    const canvas = this.canvas, c = canvas.getContext('2d');
    const cssW = canvas.clientWidth;
    if (!c || cssW <= 0) return;
    const dpr = window.devicePixelRatio || 1, b = this.box();
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssW * b.h / b.w * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const scale = canvas.width / b.w;
    setTextPixels(scale);
    layer.imageSmoothingEnabled = false;
    layer.clearRect(0, 0, view.w, H);
    if (this.scene?.backdrop !== 'none') { layer.fillStyle = 'rgb(12, 10, 24)'; layer.fillRect(0, 0, view.w, H); }
    const backdrop = this.scene && backdrops[this.scene.backdrop];
    if (backdrop) layer.drawImage(backdrop, 0, 0);
    const part = this.broken ? null : this.part;
    try {
      part?.overlay?.draw(layer);
      c.imageSmoothingEnabled = false;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(layerCanvas, b.x, b.y, b.w, b.h, 0, 0, canvas.width, canvas.height);
      c.setTransform(scale, 0, 0, scale, -b.x * scale, -b.y * scale);
      c.globalAlpha = 1;
      part?.text?.(c);
      part?.overlay?.drawText?.(c);
    } catch (err) { this.fail(err); }
  }
}

// One clock for every stage: fixed steps like the game's, and it stops while no stage is awake.
const STEP_MS = 1000 / STEP_HZ;
let running = false, last = 0, owed = 0;
function frame(now: number): void {
  const live = [...stages].filter(s => s.isAwake);
  if (!live.length || document.hidden) { running = false; return; }
  owed += Math.min(100, now - last);
  last = now;
  while (owed >= STEP_MS) { for (const s of live) s.step(); owed -= STEP_MS; }
  const layer = layerCanvas.getContext('2d');
  if (layer) for (const s of live) s.draw(layer);
  requestAnimationFrame(frame);
}
function wake(): void {
  if (running || document.hidden || ![...stages].some(s => s.isAwake)) return;
  running = true; last = performance.now(); owed = 0;
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', wake);

// --- the object the page gets --------------------------------------------------------------------------------

export interface ScriptPreview {
  /** Take an entry's lines as they stand in the editor. Call it for every entry, and again whenever one changes. */
  set(id: string, lines: readonly string[]): void;
  /** The town's name in previews. Stages showing something must be shown again to pick it up. */
  town(name: string): void;
  /** Whether there is something to show for an entry. */
  has(id: string): boolean;
  /** Make a canvas a stage. */
  stage(canvas: HTMLCanvasElement): Stage;
}

function loadPicture(name: string, url: string): Promise<void> {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => { backdrops[name] = img; }, () => console.warn(`backdrop ${name} did not decode`));
}

async function boot(): Promise<void> {
  // the game's screen as it was drawn for: 640 by 384
  setView(640 / H);
  layerCanvas.width = view.w; layerCanvas.height = H;
  await Promise.all([loadImages(), loadUiFonts(), loadPicture('town', townUrl), loadPicture('tower', towerUrl)]);
  inkImages(assetData<InkRule>('ink.json'));
  const api: ScriptPreview = {
    set: setEntry,
    town(name) { asked = name.trim(); },
    has(id) { try { return sceneFor(id, {}) !== null; } catch { return false; } },
    stage: canvas => new Stage(canvas),
  };
  Object.assign(window, { spellhavenPreview: api });
  window.dispatchEvent(new CustomEvent('spellhaven-preview', { detail: api }));
}
void boot();
