// The player's settings: which key does what, how loud the game is, and how finely the world is drawn. They belong to the player and not to a
// game, so they are kept apart from the save (their own name in storage) and are not part of the World.
// controls.ts reads the keys from here, the HUD its key hints, and the options menu changes them. This file only
// keeps the choices: whoever changes a volume hands it on to the audio engine (see applyVolumes in sound.ts).
import { readText, writeText } from '../engine/storage';
import { isRecord } from '../guards';

/** Everything that has a key. `order` is the order the options menu lists them in. */
export const ACTIONS = [
  { id: 'up', name: 'Walk up', keys: ['KeyW', 'ArrowUp'] },
  { id: 'down', name: 'Walk down', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', name: 'Walk left', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', name: 'Walk right', keys: ['KeyD', 'ArrowRight'] },
  { id: 'rune0', name: 'Fire rune', keys: ['KeyU'] },
  { id: 'rune1', name: 'Water rune', keys: ['KeyI'] },
  { id: 'rune2', name: 'Earth rune', keys: ['KeyO'] },
  { id: 'rune3', name: 'Wind rune', keys: ['KeyP'] },
  { id: 'shape0', name: 'Bolt shape', keys: ['Digit7'] },
  { id: 'shape1', name: 'Spray shape', keys: ['Digit8'] },
  { id: 'shape2', name: 'Ring shape', keys: ['Digit9'] },
  { id: 'shape3', name: 'Wall shape', keys: ['Digit0'] },
  { id: 'cast', name: 'Cast', keys: ['KeyK', 'Space'] },
  { id: 'clear', name: 'Clear runes', keys: ['KeyH'] },
  { id: 'interact', name: 'Use and talk', keys: ['KeyJ'] },
  { id: 'dodge', name: 'Dodge', keys: ['ShiftLeft', 'ShiftRight'] },
  { id: 'lock', name: 'Aim lock', keys: ['KeyL'] },
  { id: 'barNext', name: 'Next hotbar item', keys: ['KeyE'] },
  { id: 'barLast', name: 'Previous hotbar item', keys: ['KeyQ'] },
  { id: 'quick0', name: 'Quick item 1', keys: ['KeyZ'] },
  { id: 'quick1', name: 'Quick item 2', keys: ['KeyX'] },
  { id: 'grimoire', name: 'Grimoire', keys: ['KeyG'] },
  { id: 'bag', name: 'Bag', keys: ['KeyB'] },
  { id: 'craft', name: 'Craft', keys: ['KeyC'] },
  { id: 'requests', name: 'Requests', keys: ['KeyR'] },
  { id: 'mute', name: 'Mute', keys: ['KeyM'] },
] as const;
export type ActionId = typeof ACTIONS[number]['id'];
/** Is this the id of an action (a key in square brackets in the script names one)? */
export const isActionId = (id: string): id is ActionId => ACTIONS.some(a => a.id === id);
/** The four rune keys' actions, in the order of the runes. */
export const RUNE_ACTIONS: readonly ActionId[] = ['rune0', 'rune1', 'rune2', 'rune3'];
/** The shape keys' actions, in the order of the shapes (SHAPE_IDS in data/spells.ts). */
export const SHAPE_ACTIONS: readonly ActionId[] = ['shape0', 'shape1', 'shape2', 'shape3'];

/** Keys with a fixed job, which no action can take: pause and go back, the dev overlay and the asset lab. */
export const FIXED_KEYS: readonly string[] = ['Escape', 'Backquote', 'F2'];

export const VOLUMES = [
  { id: 'master', name: 'Master volume' },
  { id: 'music', name: 'Music' },
  { id: 'sfx', name: 'Sounds' },
] as const;
export type VolumeId = typeof VOLUMES[number]['id'];

/** How finely the 3D stage may be drawn, as a share of the screen's own pixels each way: half has a quarter of the pixels to work out. The player picks one; the game never changes it by itself. */
export const RESOLUTIONS = [0.5, 0.75, 1] as const;
export type Resolution = typeof RESOLUTIONS[number];

export interface Settings {
  /** The keys of each action, as KeyboardEvent codes. The first is the one the hints show. */
  keys: Partial<Record<ActionId, string[]>>;
  /** 0 to 1 each. */
  volume: Record<VolumeId, number>;
  resolution: Resolution;
}

const SLOT = 'spellhaven.settings';
const VERSION = 1;

export function defaultKeys(): Settings['keys'] {
  const keys: Settings['keys'] = {};
  for (const a of ACTIONS) keys[a.id] = [...a.keys];
  return keys;
}
export const defaultSettings = (): Settings => ({ keys: defaultKeys(), volume: { master: 1, music: 1, sfx: 1 }, resolution: 1 });

const clamp01 = (n: unknown, fallback: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback);

/** Settings from stored text. Anything missing or broken falls back to its default, and no key ends up on two actions. */
export function parseSettings(text: string | null): Settings {
  const out = defaultSettings();
  if (text === null) return out;
  try {
    const raw: unknown = JSON.parse(text);
    if (!isRecord(raw)) return out;
    const volume = isRecord(raw.volume) ? raw.volume : {}, storedKeys = isRecord(raw.keys) ? raw.keys : {};
    for (const v of VOLUMES) out.volume[v.id] = clamp01(volume[v.id], 1);
    out.resolution = RESOLUTIONS.find(r => r === raw.resolution) ?? 1;
    const taken = new Set<string>(FIXED_KEYS);
    const stored = new Map<ActionId, string[]>();
    for (const a of ACTIONS) {
      const list = storedKeys[a.id];
      if (!Array.isArray(list)) continue;
      const keys = list.filter((k): k is string => typeof k === 'string' && !taken.has(k));
      if (!keys.length) continue;
      keys.forEach(k => taken.add(k));
      stored.set(a.id, keys);
    }
    // an action the stored text does not cover keeps whichever of its default keys nobody else has taken
    for (const a of ACTIONS) {
      const keys = stored.get(a.id) ?? a.keys.filter(k => !taken.has(k));
      keys.forEach(k => taken.add(k));
      out.keys[a.id] = keys;
    }
  } catch { return defaultSettings(); }
  return out;
}

let current: Settings | null = null;

/** The settings in use. Read from storage the first time. */
export function settings(): Settings { return current ??= parseSettings(readText(SLOT)); }
export function saveSettings(): void { writeText(SLOT, JSON.stringify({ v: VERSION, ...settings() })); }
/** Forget what is in memory and read storage again (tests). */
export function reloadSettings(): Settings { current = null; return settings(); }

/** The keys of an action with none. */
const NO_KEYS: readonly string[] = Object.freeze([]);
export const keysFor = (id: ActionId): readonly string[] => settings().keys[id] ?? NO_KEYS;
/** The action a key belongs to, or null. The HUD asks this for every hotbar slot every frame, so it makes nothing. */
export function actionOf(code: string): ActionId | null {
  const keys = settings().keys;
  for (let i = 0; i < ACTIONS.length; i++) { const id = ACTIONS[i]?.id; if (id !== undefined && keys[id]?.includes(code)) return id; }
  return null;
}

/** The number row: key n takes hotbar slot n in hand. They are not in the options menu; a digit the player gives to an action stops taking its slot. */
export const SLOT_KEYS: readonly string[] = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
/** Whether a slot's number key still takes that slot (the HUD writes the number on the slot if so). */
export const slotKeyFree = (i: number): boolean => { const key = SLOT_KEYS[i]; return key === undefined || actionOf(key) === null; };

/** Give an action one key, in place of whatever it had. If another action had that key it loses it, and takes
 *  this action's old main key if that leaves it with none: the two swap. Returns false for a key that cannot be used. */
export function rebind(id: ActionId, code: string): boolean {
  if (!code || FIXED_KEYS.includes(code)) return false;
  const keys = settings().keys, old = keys[id]?.[0];
  for (const a of ACTIONS) {
    const had = keys[a.id] ?? [];
    if (a.id === id || !had.includes(code)) continue;
    const left = had.filter(k => k !== code);
    keys[a.id] = !left.length && old && old !== code ? [old] : left;
  }
  keys[id] = [code];
  saveSettings();
  return true;
}

export function resetKeys(): void { settings().keys = defaultKeys(); saveSettings(); }

/** Set a volume, rounded to a tenth. */
export function setVolume(id: VolumeId, level: number): void {
  settings().volume[id] = Math.round(clamp01(level, 1) * 10) / 10;
  saveSettings();
}

/** Set how finely the stage is drawn: the choice nearest to `share`. main.ts sizes the stage by it on the next frame. */
export function setResolution(share: number): void {
  settings().resolution = RESOLUTIONS.reduce((a, b) => (Math.abs(b - share) < Math.abs(a - share) ? b : a));
  saveSettings();
}

const NAMES: Record<string, string> = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt',
  Enter: 'Enter', Tab: 'Tab', Backspace: 'Back', CapsLock: 'Caps', Escape: 'Esc',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=',
};
/** What to write on a keycap for a key code: 'K', '4', 'Space', 'Shift'. */
export function keyLabel(code: string | undefined): string {
  if (!code) return '-';
  if (NAMES[code]) return NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num${code.slice(6)}`;
  return code.length > 5 ? code.slice(0, 5) : code;
}
/** The hint for an action: its main key. */
export const hintFor = (id: ActionId): string => keyLabel(keysFor(id)[0]);
