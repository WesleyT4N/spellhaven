// The dev build's two playtest menus, so that trying a change does not begin with a new game:
//  - "Jump to" on the title screen and in the pause menu: pick a part of the game (topics.ts), then a prepared
//    moment of it (snapshots.ts), or a point of the first week (jumps.ts makes them by playing the week with the
//    test player, so they always match the current rules).
//  - "Start again" in the pause menu of a game begun that way: the same moment afresh, to try a thing over and over.
//  - "Cheats" in the pause menu: gold, items, unlocks, the clock, a way to any area, the game's speed, and the
//    last minutes of the game to watch again or copy out (replays.ts).
// A cheat edits the World directly, as the dev script's edits do (script.ts); it is a tool, not a rule.
// Dev build only: main.ts calls installDevMenus() behind the DEV_TOOLS flag (see scenes/devSeam.ts).
import { H, view, type Ctx } from '../engine/gfx';
import { BREWING } from '../game/alchemy';
import { AREAS, areaOf } from '../game/areas';
import { addItem } from '../game/bag';
import { ITEMS, STAFF } from '../game/data/items';
import { RUNES } from '../game/data/runes';
import { DEFENSES_UNLOCK } from '../game/defense';
import { dropFlights } from '../game/flights';
import { clockText, DAY_END, EVENING_START } from '../game/calendar';
import { BED_USE, HOME_AREA } from '../game/time';
import type { World } from '../game/world';
import type { UiInput } from '../scenes/controls';
import { devSeam } from '../scenes/devSeam';
import { closeHint, dim, drawButtons, drawButtonText, menuInput, tappedOutside } from '../scenes/menu';
import type { Overlay } from '../scenes/overlays/overlay';
import { PlayScene } from '../scenes/play';
import { readText, removeText, writeText } from '../engine/storage';
import { UPGRADES } from '../game/data/upgrades';
import { build } from '../game/upgrades';
import { SKIES, SKY_IDS } from '../game/data/skies';
import { STORMGLASS } from '../game/weather';
import { loadSave } from '../game/save';
import { loadGame } from '../scenes/saving';
import { iconCentred, label, panel, type Rect } from '../scenes/ui';
import { dev } from './hook';
import { openSpellLab } from './lab';
import { jumpWorld, makeJumps, type Jump } from './jumps';
import { makeSnapshots, snapshotInLink, snapshotWorld, type Snapshot } from './snapshots';
import { TOPICS, WEEK, type TopicId } from './topics';
import { setScene } from '../scenes/scene';
import { must } from '../must';
import { momentBox } from './momentBox';
import { drawDebugText } from './debugText';
import { markOf } from './recording';
import { changedByHand, copyLast, installReplays, secondsKept, watchCode, watchLast } from './replays';
import { momentCode, momentFromCode, momentOf, momentsFrom, momentsText, withMoment, type Moment } from './moments';

// The build packs the jump points in (vite.config.ts plays the week while building); the dev server does not,
// and the page plays the week itself the first time the menu opens.
declare const __JUMPS__: Jump[] | null | undefined;
let jumps: Jump[] | null = typeof __JUMPS__ === 'undefined' ? null : __JUMPS__;
// The snapshots (snapshots.ts) are packed in the same way, and so is the one a preview build opens in
// (`PREVIEW_SNAPSHOT=raid-eve npm run build`); the dev server makes them with the jump points.
declare const __SNAPSHOTS__: Snapshot[] | null | undefined;
declare const __OPEN_IN__: string | null | undefined;
let snapshots: Snapshot[] | null = typeof __SNAPSHOTS__ === 'undefined' ? null : __SNAPSHOTS__;

/** Where a page keeps its moments (moments.ts), beside the save slot. */
const MOMENTS = 'spellhaven.moments';
const kept = (): Moment[] => momentsFrom(readText(MOMENTS));
function keep(moment: Moment): void { writeText(MOMENTS, momentsText(withMoment(kept(), moment))); }

/** One moment to start from: a kept one, a snapshot or a point of the week. `world` gives a World of its own each call, or null for a kept moment this build cannot read. */
interface Entry { label: string; night: boolean; world: () => World | null }
/** One button of the Jump to menu's first list: a part of the game and its moments. */
interface Group { label: string; icon: string; entries: Entry[] }
let groups: Group[] | null = null;
/** The topics with their snapshots, the week's points under the week's. Null until they are made (the dev server makes them on first use). */
function made(make: boolean): Group[] | null {
  if (groups) return groups;
  if (!jumps || !snapshots) {
    if (!make) return null;
    jumps = jumps ?? makeJumps();
    snapshots = snapshots ?? makeSnapshots(jumps);
  }
  groups = grouped(snapshots, jumps);
  return groups;
}
/** Snapshots and jump points sorted under their topics, in the menu's order. */
export function grouped(shots: Snapshot[], points: Jump[]): Group[] {
  const of = (id: TopicId): Entry[] => [
    ...shots.filter(s => s.topic === id).map(s => ({ label: s.label, night: false, world: () => snapshotWorld(s) })),
    ...(id === WEEK ? points.map(j => ({ label: j.label, night: j.night === true, world: () => jumpWorld(j) })) : []),
  ];
  return TOPICS.map(t => ({ label: t.label, icon: t.icon, entries: of(t.id) }));
}
/** The menu's first list: the page's kept moments, newest first, if it has any, then the topics. */
function menuGroups(): Group[] | null {
  const list = made(false), mine = kept();
  return list && [...(mine.length ? [{ label: 'Kept moments', icon: 'icon_pin', entries: mine.map(m => ({ label: m.name, night: false, world: () => loadSave(m.save) })) }] : []), ...list];
}

/** How a game that was jumped into began, by its World: what "Start again" goes back to, and whether that game saves. */
const starts = new WeakMap<World, { from: () => World | null; keep: boolean }>();
function begun(from: () => World | null, keep: boolean): World | null {
  const world = from();
  if (world) starts.set(world, { from, keep });
  return world;
}
/** The pause menu's "Start again": the moment this game was jumped into, afresh. Null for a game begun any other way. */
function again(scene: PlayScene): (() => void) | null {
  const start = starts.get(scene.world);
  return start ? () => { const world = begun(start.from, start.keep); if (world) setScene(new PlayScene(world, { keep: start.keep })); } : null;
}

/**
 * The World the page opens in instead of the title screen: the snapshot its link names (`#snapshot=raid-eve`),
 * or else the one its build was made for. Null for neither, or for a name that is not a snapshot.
 */
export function openingWorld(hash: string): World | null {
  const id = snapshotInLink(hash) ?? (typeof __OPEN_IN__ === 'undefined' ? null : __OPEN_IN__);
  if (id === null) return null;
  made(true);
  const shot = snapshots?.find(s => s.id === id);
  return shot ? begun(() => snapshotWorld(shot), false) : null;
}

const COL_W = 196, PAD = 16, HEAD = 46, FOOT = 22;
/** A row's height: 30, less when the menu has more rows than the screen has room for at that. */
const rowH = (rows: number): number => Math.min(30, Math.floor((H - HEAD - FOOT - 8) / rows));

/** A menu of buttons in two columns, filled down the first column and then the second. */
class Grid {
  index = 0;
  constructor(private count: () => number) {}
  private rows(): number { return Math.max(1, Math.ceil(this.count() / 2)); }
  box(): Rect {
    const w = COL_W * 2 + PAD * 3, h = HEAD + this.rows() * rowH(this.rows()) + FOOT;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  rects(): Rect[] {
    const b = this.box(), rows = this.rows();
    return Array.from({ length: this.count() }, (_, i) => ({ x: b.x + PAD + Math.floor(i / rows) * (COL_W + PAD), y: b.y + HEAD + (i % rows) * rowH(rows), w: COL_W, h: rowH(rows) - 4 }));
  }
  /** One step of input. Returns the button chosen, or null. */
  input(ui: UiInput): number | null {
    const n = this.count(), rows = this.rows();
    if (ui.right && this.index + rows < n) this.index += rows;
    if (ui.left && this.index - rows >= 0) this.index -= rows;
    return n ? menuInput(this, ui, this.rects()) : null;
  }
  /** `marked` buttons carry a moon at each end (the Jump menu's defense-night days), and `icons` go at a button's left end. */
  draw(c: Ctx, marked: boolean[] = [], icons: string[] = []): void {
    dim(c); panel(c, 'panel_parchment', this.box()); drawButtons(c, this.rects(), this.index);
    this.rects().forEach((r, i) => { const icon = icons[i]; if (icon) iconCentred(c, icon, r.x + 15, r.y + r.h / 2); });
    this.rects().forEach((r, i) => { if (marked[i]) for (const x of [r.x + 13, r.x + r.w - 13]) iconCentred(c, 'icon_moon', x, r.y + r.h / 2); });
  }
  /** Marked buttons' words are red (cream when chosen, like any button). */
  drawText(c: Ctx, title: string, labels: string[], foot: string, marked: boolean[] = []): void {
    const b = this.box();
    label(c, title, b.x + b.w / 2, b.y + 32, { size: 32, align: 'center' });
    drawButtonText(c, this.rects(), labels.map((l, i) => marked[i] ? '' : l), this.index);
    this.rects().forEach((r, i) => { const l = labels[i]; if (marked[i] && l !== undefined) label(c, l, r.x + r.w / 2, r.y + r.h / 2 + 5, { align: 'center', color: i === this.index ? 'cream' : 'hp' }); });
    label(c, foot, b.x + b.w / 2, b.y + b.h - 10, { align: 'center', color: 'text_muted', size: 14 });
  }
}

/**
 * The menu of places to start from: on the title screen, and in a game from the pause menu. First the parts of the
 * game, then the moments of the one chosen; closing those goes back to the parts.
 */
export class JumpOverlay implements Overlay {
  private groups: Group[] | null = menuGroups();
  private open: Group | null = null;
  private grid = new Grid(() => this.labels().length);
  /** Where the first list was left, to come back to. */
  private at = 0;
  /** Steps this menu has been open: the week is played on the third, once "playing the week" is on screen. */
  private waited = 0;
  /** A saved game exists: jumping in will take its place the first time the game saves. */
  private saved = loadGame() !== null;
  /** `replaces`: the game jumped into saves, so it takes a saved game's place (the title screen's way in). */
  constructor(private go: (world: World) => void, private replaces = true) {}

  private labels(): string[] { return (this.open?.entries ?? this.groups ?? []).map(x => x.label); }
  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.grid.box())) {
      if (!this.open) return 'close';
      this.open = null; this.grid.index = this.at;
      return;
    }
    if (!this.groups) { if (++this.waited >= 3) { made(true); this.groups = menuGroups(); } return; }
    const chosen = this.grid.input(ui);
    if (chosen === null) return;
    if (!this.open) { this.open = must(this.groups[chosen], 'the chosen part of the game'); this.at = chosen; this.grid.index = 0; return; }
    // a kept moment this build can no longer read stays where it is: nothing happens
    const world = begun(must(this.open.entries[chosen], 'the chosen moment').world, this.replaces);
    if (!world) return;
    this.go(world);
    return 'close';
  }
  private marked(): boolean[] { return this.open?.entries.map(j => j.night) ?? []; }
  draw(c: Ctx): void { this.grid.draw(c, this.marked(), this.open ? [] : this.groups?.map(g => g.icon)); }
  drawText(c: Ctx): void {
    const hint = closeHint(undefined, this.open ? 'back' : 'close');
    const foot = !this.groups ? 'The test player is playing the week...' : this.saved && this.replaces ? `Takes the place of the saved game. ${hint}` : hint;
    this.grid.drawText(c, this.open?.label ?? 'Jump to', this.labels(), foot, this.marked());
  }
}

/** The steps a second the game runs at, as a multiple: the Cheats menu steps through these. */
const STAGE_ROWS = [1600, 768, 384];
const SPEEDS = [1, 2, 4, 8];
/** The entry after `v` in `list`, back to the first after the last (or when `v` is not in it). */
const nextOf = <T>(list: readonly T[], v: T): T => must(list[(list.indexOf(v) + 1) % list.length], 'an entry of a non-empty list');
const name = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);
const unlock = (w: World, flag: string): void => { if (!w.progress.unlocks.includes(flag)) w.progress.unlocks.push(flag); };

/** What a cheat may ask of the play scene. */
type CheatScene = Pick<PlayScene, 'sleepSoon'>;
/** What a cheat leaves to the menu: shut every menu and play on, or do something with the last minutes (replays.ts). */
type CheatDid = 'play' | 'watch' | 'copy' | 'paste' | 'lab';
interface Cheat { label: (w: World) => string; run: (w: World, scene: CheatScene) => void | CheatDid }

/** Start a game that is a look and not the player's own: it does not save (a jump from inside a game, a pasted moment). */
const look = (world: World): void => setScene(new PlayScene(world, { keep: false }));

function goTo(w: World, area: string): void {
  const a = areaOf(area);
  w.mage.area = a.id; w.mage.x = a.start.x; w.mage.y = a.start.y;
  dropFlights(w);
}

/** The text box a code is pasted into: a moment is kept and played from, a recording is watched. */
function pasteBox(scene: PlayScene): void {
  momentBox({ title: 'Paste a moment or a recording', onLoad: async text => {
    if (await watchCode(text, scene)) return true;
    const m = await momentFromCode(text), world = m && loadSave(m.save);
    if (!m || !world) return false;
    keep(m);
    look(world);
    return true;
  } });
}

/** The last minutes of the game as a code in the text box. */
async function copyBox(scene: PlayScene): Promise<void> {
  const seconds = secondsKept(scene), copied = await copyLast(scene);
  if (!copied) return;
  // changed outside the rules (the browser's console, say), it still plays, but not as what was seen
  momentBox({ title: `The last ${seconds} seconds${copied.exact ? '' : ' (will not replay exactly)'}`, code: copied.code });
}

/** The cheats, in the menu's order. One that returns 'play' shuts the menus so the game goes on at once. */
export const CHEATS: Cheat[] = [
  // moments (moments.ts): this game frozen and kept on the page, where the Jump to menu lists it
  { label: () => `Keep this moment (${kept().length} kept)`, run: w => { keep(momentOf(w)); } },
  // its code, to paste into another page's dev build or to send to whoever is fixing a bug
  { label: () => 'Copy this moment', run: w => { const m = momentOf(w); void momentCode(m).then(code => { momentBox({ title: m.name, code }); }); } },
  // the last minutes as they were played (replays.ts): watched again, or as a code like a moment's
  { label: () => 'Watch the last minutes', run: () => 'watch' },
  { label: () => 'Copy the last minutes', run: () => 'copy' },
  { label: () => 'Paste a code', run: () => 'paste' },
  { label: () => 'Forget kept moments', run: () => { removeText(MOMENTS); } },
  // the asset lab's test ground, where a spell's reach and area can be changed while playing (lab/reach.ts)
  { label: () => 'Spell lab', run: () => 'lab' },
  { label: () => 'Gold +100', run: w => { w.progress.gold += 100; } },
  { label: () => '5 of every item', run: w => { for (const row of ITEMS) if (row.id !== STAFF) addItem(w.bag, row.id, 5); } },
  { label: () => 'Unlock runes, bench, defenses', run: w => { for (const r of RUNES) if (r.unlock) unlock(w, r.unlock); unlock(w, BREWING); unlock(w, DEFENSES_UNLOCK); } },
  { label: () => 'Full health and mana', run: w => { w.mage.hp = w.mage.maxHp; w.mage.mana = w.mage.maxMana; } },
  { label: w => `Monsters: ${w.monsters.calm ? 'calm' : 'awake'}`, run: w => { w.monsters.calm = !w.monsters.calm; } },
  { label: () => `Speed: ${dev.speed}x`, run: () => { dev.speed = nextOf(SPEEDS, dev.speed); } },
  { label: () => `Frame timer: ${dev.timing ? 'on' : 'off'}`, run: () => { dev.timing = !dev.timing; } },
  { label: () => `Auto dash: ${devSeam.autoDash ? 'on' : 'off'}`, run: () => { devSeam.autoDash = !devSeam.autoDash; } },
  // the stage is drawn at up to this many rows of pixels (384 is one for each game pixel); main.ts sizes it again when this changes
  { label: () => `Stage size: ${dev.stageRows === 1600 ? 'full' : `${dev.stageRows / 384}x`}`, run: () => { dev.stageRows = nextOf(STAGE_ROWS, dev.stageRows); } },
  { label: w => `Clock +1 hour (${clockText(w.time.minutes, 10)})`, run: w => { w.time.minutes = Math.min(DAY_END - 1, w.time.minutes + 60); } },
  { label: () => 'Skip to 6 PM', run: w => { if (w.time.minutes < EVENING_START) { w.time.minutes = EVENING_START; w.time.tick = 0; } } },
  // today's weather, and the stormglass that makes tomorrow's
  { label: w => `Weather: ${SKIES.find(s => s.id === w.weather.today)?.name ?? ''}`, run: w => { w.weather.today = nextOf(SKY_IDS, w.weather.today); w.weather.day = w.time.day; } },
  { label: () => 'Build the whole tower', run: w => { for (const u of UPGRADES) if (u.id !== STORMGLASS) build(w, u.id, []); w.tower.upgrades.order = { id: STORMGLASS, day: w.time.day - 1 }; } },
  {
    // he is stood at his bed and the play scene presses sleep for him, so the night's rules all run
    label: () => 'Sleep until morning',
    run: (w, scene) => {
      const bed = areaOf(HOME_AREA).props.find(p => p.use === BED_USE);
      if (!bed) return;
      goTo(w, HOME_AREA);
      w.mage.x = bed.x; w.mage.y = bed.y + (bed.solid?.down ?? 0) + 8;
      scene.sleepSoon();
      return 'play';
    },
  },
  ...Object.keys(AREAS).map((id): Cheat => ({ label: () => `Go to: ${name(id)}`, run: w => { goTo(w, id); return 'play'; } })),
];

/** The pause menu's Cheats menu. */
export class CheatsOverlay implements Overlay {
  private grid = new Grid(() => CHEATS.length);
  constructor(private scene: PlayScene) {}

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.grid.box())) return 'close';
    const chosen = this.grid.input(ui);
    if (chosen === null) return;
    // shutting every menu takes this one with it, so there is nothing left to close
    const world = this.scene.world, before = markOf(world);
    const did = must(CHEATS[chosen], 'the chosen cheat').run(world, this.scene);
    if (markOf(world) !== before) changedByHand(this.scene);
    if (did === 'watch') { watchLast(this.scene); return; }
    if (did === 'copy') { void copyBox(this.scene); return; }
    if (did === 'paste') { pasteBox(this.scene); return; }
    if (did === 'lab') { openSpellLab(); return; }
    if (did === 'play') this.scene.overlays.clear();
  }
  draw(c: Ctx): void { this.grid.draw(c); }
  drawText(c: Ctx): void { this.grid.drawText(c, 'Cheats', CHEATS.map(x => x.label(this.scene.world)), closeHint()); }
}

export function installDevMenus(): void {
  devSeam.jump = go => new JumpOverlay(go);
  // a game jumped into from inside another is a look, not the player's game: it does not save
  devSeam.pause = scene => {
    const over = again(scene);
    return [
      ...(over ? [{ label: 'Start again', run: over }] : []),
      { label: 'Jump to', run: () => { scene.overlays.push(new JumpOverlay(look, false)); } },
      { label: 'Cheats', run: () => { scene.overlays.push(new CheatsOverlay(scene)); } },
    ];
  };
  devSeam.debugText = drawDebugText;
  installReplays();
}
