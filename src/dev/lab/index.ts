// Opening and closing the asset lab (lab.ts), and `window.spellhavenLab`, the hook that lets a script or the
// console drive it. Dev build only: main.ts calls installLab() behind the DEV_TOOLS flag.
//
//   F2                 open the lab, or go back to the game
//   #lab               open the page straight in the lab; #lab/fx/lock-on opens one entry (#lab/play/fx:campfire
//                      plays a toon effect on the test ground)
//   #spell-lab         open the page on the test ground with a spell picked, to change how far spells reach. A claude.ai
//                      page is handed only letters, digits and dashes after the #, so this is its name there
import { getScene, setScene, type Scene } from '../../scenes/scene';
import { LabScene, TABS, type Tab } from './lab';
import type { ReachField } from './reach';
import type { TestGround } from './testGround';
import { watched } from '../hook';
import type { World } from '../../game/world';

let lab: LabScene | null = null;
/** The scene the lab was opened over. */
let under: Scene | null = null;

const isTab = (v: unknown): v is Tab => TABS.some(t => t === v);
const isOpen = (): boolean => lab !== null && getScene() === lab;

/** The address is a convenience: a page inside a sandboxed frame (a published build) may not change it. */
function setHash(url: string): void {
  try { history.replaceState(null, '', url); } catch { /* not allowed here */ }
}

function writeHash(): void {
  if (!lab) return;
  setHash(`#lab/${lab.tab}/${encodeURIComponent(lab.pick[lab.tab])}`);
}

export function openLab(tab?: string, key?: string): void {
  // one LabScene for the life of the page, so tweaks and the "as it was" copies survive closing and reopening
  lab ??= new LabScene(closeLab, writeHash);
  if (!isOpen()) {
    under = getScene();
    setScene(lab);
    lab.show();
  }
  lab.select(isTab(tab) ? tab : lab.tab, key);
}

/** Open the lab on the test ground with a spell picked, ready to change its reach: the Cheats menu's way in, for a phone. */
export function openSpellLab(): void { openLab('play'); if (lab && !lab.spell) lab.choose('sprinkle', false); }

export function closeLab(): void {
  if (!lab || !isOpen()) return;
  lab.hide();
  if (under) setScene(under);
  setHash(location.pathname + location.search);
  document.getElementById('game')?.focus();
}

/** `window.spellhavenLab`: what a script or the browser tests can ask of the lab. */
function makeLabHook() {
  return {
    /** Open the lab, on a tab ('sprites', 'anims', 'fx', 'sounds', 'play') and an entry of it. */
    open: openLab,
    close: closeLab,
    isOpen,
    /** The keys a tab lists (folders of sprites end in "/*"). */
    list(tab: Tab): string[] { lab ??= new LabScene(closeLab, writeHash); return lab.items(tab).map(i => i.key); },
    /** Advance the lab n steps, for when the game's clock is stopped (window.spellhaven.manual()). */
    step(n = 1): void { for (let i = 0; i < n; i++) lab?.update(); },
    /** View settings: spellhavenLab.view({ zoom: 3, bg: 'dark', paused: true, speed: 0.5, dir: 'south', ink: false }). */
    view(o: Partial<Pick<LabScene, 'zoom' | 'bg' | 'paused' | 'ink' | 'speed' | 'dir' | 'grid' | 'marks' | 'fitted' | 'stand' | 'flip' | 'angle' | 't'>> & Partial<Pick<TestGround, 'mana' | 'respawn' | 'boxes'>> & { along?: string[] }): void {
      if (!lab) return;
      const { along, mana = lab.ground.mana, respawn = lab.ground.respawn, boxes = lab.ground.boxes, ...rest } = o;
      Object.assign(lab, rest);
      Object.assign(lab.ground, { mana, respawn, boxes });
      if (along) lab.along = new Set(along);
      lab.refresh();
    },
    /** Test ground: cast a spell by its id in the spell table, as its runes and then cast. */
    cast(spell: string): void { openLab('play', spell); },
    /** Test ground: change one number of a spell's reach ('range', 'speed', 'dist', 'radius' or 'len'), and what has changed as text. */
    reach(spell: string, field: ReachField, value: number): string { lab?.reach.set(spell, field, value); lab?.refresh(); return lab?.reach.text() ?? ''; },
    /** Test ground: its World (plain data), or null before the tab has been opened. */
    get world(): World | null { return lab?.ground.scene?.world ?? null; },
    /** Test ground: the last few events as text. */
    log: (): string[] => [...(lab?.ground.log ?? [])],
    /** Tweak one value: spellhavenLab.set('fx/effects.json', 'effects.fireball-shot.fps', 20). */
    set(json: string, path: string, value: number | boolean | string): void { lab?.tweaks.set(json, path, value); lab?.refresh(); },
    /** Unsaved tweaks, by file. */
    dirty: (): Record<string, string[]> => lab?.tweaks.dirty() ?? {},
    /** Write a file back through the dev server (npm run dev). */
    save: (json: string): Promise<boolean> => lab?.save(json) ?? Promise.resolve(false),
    state: (): { open: boolean; tab?: Tab; pick?: string; t?: number; canSave?: boolean | null } => (lab ? { open: isOpen(), tab: lab.tab, pick: lab.pick[lab.tab], t: lab.t, canSave: lab.canSave } : { open: false }),
  };
}
export type LabHook = ReturnType<typeof makeLabHook>;

export function installLab(): void {
  window.addEventListener('keydown', e => {
    if (e.code !== 'F2') return;
    e.preventDefault();
    if (isOpen()) closeLab(); else openLab();
  });
  Object.assign(window, { spellhavenLab: watched(makeLabHook(), ['isOpen', 'list', 'state'] as const) });
  const fromHash = (): void => {
    const m = /^#lab(?:\/(\w+))?(?:\/(.+))?$/.exec(location.hash);
    if (location.hash === '#spell-lab') openSpellLab();
    else if (m) openLab(m[1], m[2] && decodeURIComponent(m[2]));
  };
  window.addEventListener('hashchange', fromHash);
  fromHash();
}
