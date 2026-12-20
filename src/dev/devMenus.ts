// The dev build's two playtest menus, so that trying a change does not begin with a new game:
//  - "Jump to" on the title screen: start from a point of the first week (jumps.ts makes them by playing the
//    week with the test player, so they always match the current rules).
//  - "Cheats" in the pause menu: gold, items, unlocks, the clock, a way to any area, and the game's speed.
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
import { loadGame } from '../scenes/saving';
import { iconCentred, label, panel, type Rect } from '../scenes/ui';
import { dev } from './hook';
import { jumpWorld, makeJumps, type Jump } from './jumps';
import { makeSnapshots, snapshotInLink, snapshotWorld, type Snapshot } from './snapshots';
import { setScene } from '../scenes/scene';
import { must } from '../must';

// The build packs the jump points in (vite.config.ts plays the week while building); the dev server does not,
// and the page plays the week itself the first time the menu opens.
declare const __JUMPS__: Jump[] | null | undefined;
let jumps: Jump[] | null = typeof __JUMPS__ === 'undefined' ? null : __JUMPS__;
// The snapshots (snapshots.ts) are packed in the same way, and so is the one a preview build opens in
// (`PREVIEW_SNAPSHOT=raid-eve npm run build`); the dev server makes them with the jump points.
declare const __SNAPSHOTS__: Snapshot[] | null | undefined;
declare const __OPEN_IN__: string | null | undefined;
let snapshots: Snapshot[] | null = typeof __SNAPSHOTS__ === 'undefined' ? null : __SNAPSHOTS__;

/** One button of the Jump to menu: a snapshot or a point of the week. */
interface Entry { label: string; night: boolean; world: () => World }
let entries: Entry[] | null = null;
/** The menu's buttons, snapshots first. Null until the points are made (the dev server makes them on first use). */
function made(make: boolean): Entry[] | null {
  if (entries) return entries;
  if (!jumps || !snapshots) {
    if (!make) return null;
    jumps = jumps ?? makeJumps();
    snapshots = snapshots ?? makeSnapshots(jumps);
  }
  const js = jumps, ss = snapshots;
  entries = [...ss.map(s => ({ label: s.label, night: false, world: () => snapshotWorld(s) })), ...js.map(j => ({ label: j.label, night: j.night === true, world: () => jumpWorld(j) }))];
  return entries;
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
  return shot ? snapshotWorld(shot) : null;
}

const COL_W = 196, ROW_H = 30, PAD = 16, HEAD = 46, FOOT = 22;

/** A menu of buttons in two columns, filled down the first column and then the second. */
class Grid {
  index = 0;
  constructor(private count: () => number) {}
  private rows(): number { return Math.max(1, Math.ceil(this.count() / 2)); }
  box(): Rect {
    const w = COL_W * 2 + PAD * 3, h = HEAD + this.rows() * ROW_H + FOOT;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  rects(): Rect[] {
    const b = this.box(), rows = this.rows();
    return Array.from({ length: this.count() }, (_, i) => ({ x: b.x + PAD + Math.floor(i / rows) * (COL_W + PAD), y: b.y + HEAD + (i % rows) * ROW_H, w: COL_W, h: ROW_H - 4 }));
  }
  /** One step of input. Returns the button chosen, or null. */
  input(ui: UiInput): number | null {
    const n = this.count(), rows = this.rows();
    if (ui.right && this.index + rows < n) this.index += rows;
    if (ui.left && this.index - rows >= 0) this.index -= rows;
    return n ? menuInput(this, ui, this.rects()) : null;
  }
  /** `marked` buttons carry a moon at each end (the Jump menu's defense-night days). */
  draw(c: Ctx, marked: boolean[] = []): void {
    dim(c); panel(c, 'panel_parchment', this.box()); drawButtons(c, this.rects(), this.index);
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

/** The title screen's menu of jump points. */
export class JumpOverlay implements Overlay {
  private grid = new Grid(() => made(false)?.length ?? 0);
  /** Steps this menu has been open: the week is played on the third, once "playing the week" is on screen. */
  private waited = 0;
  /** A saved game exists: jumping in will take its place the first time the game saves. */
  private saved = loadGame() !== null;
  /** `replaces`: the game jumped into saves, so it takes a saved game's place (the title screen's way in). */
  constructor(private go: (world: World) => void, private replaces = true) {}

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.grid.box())) return 'close';
    const list = made(false);
    if (!list) { if (++this.waited >= 3) made(true); return; }
    const chosen = this.grid.input(ui);
    if (chosen === null) return;
    this.go(must(list[chosen], 'the chosen jump').world());
    return 'close';
  }
  private marked(): boolean[] { return (made(false) ?? []).map(j => j.night); }
  draw(c: Ctx): void { this.grid.draw(c, this.marked()); }
  drawText(c: Ctx): void {
    const list = made(false);
    const foot = !list ? 'The test player is playing the week...' : this.saved && this.replaces ? `Takes the place of the saved game. ${closeHint()}` : closeHint();
    this.grid.drawText(c, 'Jump to', (list ?? []).map(j => j.label), foot, this.marked());
  }
}

/** The steps a second the game runs at, as a multiple: the Cheats menu steps through these. */
const STAGE_ROWS = [1600, 768, 384];
const SPEEDS = [1, 2, 4, 8];
/** The entry after `v` in `list`, back to the first after the last (or when `v` is not in it). */
const nextOf = (list: number[], v: number): number => must(list[(list.indexOf(v) + 1) % list.length], 'an entry of a non-empty list');
const name = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);
const unlock = (w: World, flag: string): void => { if (!w.progress.unlocks.includes(flag)) w.progress.unlocks.push(flag); };

/** What a cheat may ask of the play scene. */
type CheatScene = Pick<PlayScene, 'sleepSoon'>;
interface Cheat { label: (w: World) => string; run: (w: World, scene: CheatScene) => void | 'play' | 'jump' }

function goTo(w: World, area: string): void {
  const a = areaOf(area);
  w.mage.area = a.id; w.mage.x = a.start.x; w.mage.y = a.start.y;
  dropFlights(w);
}

/** The cheats, in the menu's order. One that returns 'play' shuts the menus so the game goes on at once. */
export const CHEATS: Cheat[] = [
  // the Jump to menu, from inside a game: a snapshot or a point of the week takes this game's place on screen
  { label: () => 'Jump to...', run: () => 'jump' },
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
    const did = must(CHEATS[chosen], 'the chosen cheat').run(this.scene.world, this.scene);
    if (did === 'play') this.scene.overlays.clear();
    // a game jumped into from here is a look, not the player's game: it does not save
    if (did === 'jump') this.scene.overlays.push(new JumpOverlay(world => setScene(new PlayScene(world, { keep: false })), false));
  }
  draw(c: Ctx): void { this.grid.draw(c); }
  drawText(c: Ctx): void { this.grid.drawText(c, 'Cheats', CHEATS.map(x => x.label(this.scene.world)), closeHint()); }
}

export function installDevMenus(): void {
  devSeam.jump = go => new JumpOverlay(go);
  devSeam.cheats = scene => new CheatsOverlay(scene);
}
