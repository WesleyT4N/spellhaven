// Toasts: short lines of text that appear at the top of the screen for a moment when something worth telling the
// player happens (a fizzle, a new spell, a rune unlocking). The list belongs to the play scene, like the effects:
// it is not part of the World and is not saved. Another system adds its own lines to toastFor. (notes.ts is the pickup
// notes that float over the world.)
import { view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { STEP_HZ } from '../game/clock';
import { itemRow } from '../game/data/items';
import { recipeRow } from '../game/data/recipes';
import { RUNES } from '../game/data/runes';
import { TWIN_RUNES } from '../game/data/skills';
import { shapeRow, spellRow } from '../game/data/spells';
import { isFeatureEvent } from '../features/events';
import { featureToast } from '../features/looks';
import type { GameEvent } from '../game/events';
import { line, withTown } from '../game/script';
import { upgradeRow } from '../game/data/upgrades';
import { wardRow } from '../game/data/wards';
import { hudPart } from './hudParts';
import { MAKE_REFUSED, PLACE_REFUSED } from './overlays/craft';
import { nameOfVillager, rewardLine } from './requestText';
import { requestTitle } from './requestView';
import { wrap } from './overlays/wrap';
import { touchButtons } from './touch';
import { label, lineH, uiFont } from './ui';

export interface Toast { text: string; t: number }

/** How long a toast stays, in steps, and the most shown at once. */
const TOAST_STEPS = 3 * STEP_HZ, MAX_TOASTS = 3;

/** The line an event puts on screen, if any. */
export function toastFor(e: GameEvent): string | null {
  if (isFeatureEvent(e)) return featureToast(e);
  if (e.type === 'spell-fizzled') return e.reason === 'empty' ? 'Press a rune first, then cast.' : e.reason === 'mana' ? 'Not enough mana.' : e.reason === 'shape' ? 'You have not learned that shape yet.' : 'The runes fizzle.';
  if (e.type === 'shape-refused') return 'You have not learned that shape yet.';
  if (e.type === 'shape-learned') return `New shape: ${shapeRow(e.shape).name}.`;
  if (e.type === 'spell-discovered') return `New spell: ${spellRow(e.spell).name}.`;
  if (e.type === 'spell-hinted') return 'A hint was written in your grimoire.';
  if (e.type === 'rune-locked') return 'That rune is still dark.';
  if (e.type === 'level-up') return `Level ${e.level}!`;
  if (e.type === 'skill-learned' && e.skill === TWIN_RUNES) return 'Your staff holds two runes now.';
  if (e.type === 'second-breath') return 'Second breath!';
  if (e.type === 'rune-unlocked') return `A new rune wakes: ${RUNES.find(r => r.id === e.rune)?.name ?? e.rune}.`;
  if (e.type === 'brew-ready') return `Your ${itemRow(recipeRow(e.recipe)?.makes ?? '')?.name.toLowerCase() ?? 'potion'} is ready at the bench.`;
  if (e.type === 'upgrade-built') return `Isolde built your ${upgradeRow(e.upgrade)?.name.toLowerCase() ?? 'order'} overnight.`;
  if (e.type === 'repaired') return 'The alchemy bench is mended. You can brew potions now.';
  if (e.type === 'act-refused' && (e.act === 'use' || e.act === 'collect')) {
    return e.reason === 'full' ? 'You do not need that right now.' : e.reason === 'items' ? 'You have none left.' : e.reason === 'not-ready' ? 'The potion is still brewing.' : null;
  }
  if (e.type === 'request-opened') return e.source === 'board' ? 'A new note is pinned to the request board.' : null;
  if (e.type === 'request-taken') return `New request: ${requestTitle(e.request)}.`;
  if (e.type === 'request-done') return `Request done: ${requestTitle(e.request)}. ${rewardLine(e.reward, e.hearts, e.villager)}`;
  if (e.type === 'request-failed') return e.reason === 'spoiled' ? `Request spoiled: ${requestTitle(e.request)}.` : e.reason === 'expired' ? `A request ran out: ${requestTitle(e.request)}.` : `${nameOfVillager(e.villager)} is gone, and the request with them.`;
  // the defense night (stream I)
  if (e.type === 'defenses-unlocked') return 'You can make defenses now.';
  if (e.type === 'bell-rang') return 'The inn bell rings. The villagers are heading inside.';
  if (e.type === 'night-started') return 'Night falls. Keep the monsters out of the inn!';
  if (e.type === 'wave-started') return e.wave === e.of ? 'The last wave is coming!' : `Wave ${e.wave} of ${e.of} is coming.`;
  if (e.type === 'defense-spent') return `${wardRow(e.ward)?.name ?? 'A defense'} is spent.`;
  if (e.type === 'defense-lifted') return e.refund ? 'You take it back into your pack.' : 'You clear it away.';
  if (e.type === 'defense-made') return `${wardRow(e.ward)?.name ?? 'A defense'} made. It is on your hotbar.`;
  if (e.type === 'town-named') return withTown(line('toast.named'), e.name);
  if (e.type === 'no-staff') return 'Take your staff in hand to cast.';
  if (e.type === 'act-refused' && e.act === 'make') return MAKE_REFUSED[e.reason] ?? null;
  if (e.type === 'act-refused' && e.act === 'bar') return e.reason === 'full' ? 'The hotbar is full.' : null;
  if (e.type === 'shield-broken') return line('raise.broken');
  if (e.type === 'barrier-broken') return 'A barrier dome has been broken through!';
  if (e.type === 'act-refused' && e.act === 'place') return PLACE_REFUSED[e.reason] ?? null;
  if (e.type === 'act-refused' && e.act === 'lift') return e.reason === 'busy' ? 'The dome will not come down tonight.' : 'There is no defense beside you.';
  // the garden: why the interact key did nothing at a plot, or an earth spell made no more of them
  if (e.type === 'plot-refused') return line(`garden.${e.reason}`);
  return null;
}

export function toastsFromEvents(list: Toast[], events: readonly GameEvent[]): void {
  for (const e of events) {
    const text = toastFor(e);
    if (!text) continue;
    // the same line again restarts its clock rather than stacking up
    const same = list.find(n => n.text === text);
    if (same) same.t = 0; else list.push({ text, t: 0 });
  }
  if (list.length > MAX_TOASTS) list.splice(0, list.length - MAX_TOASTS);
}

export function stepToasts(list: Toast[]): void {
  for (let i = list.length - 1; i >= 0; i--) { const t = list[i]; if (t && ++t.t >= TOAST_STEPS) list.splice(i, 1); }
}

/** The widest a line runs before it wraps, and the lowest one may sit with the touch buttons on screen (the highest of them starts under it). */
const TOAST_W = 420, TOUCH_FLOOR = 165;

/** `top`: where the panels at the top of the screen end. The first line goes just under them. */
export function drawToasts(c: Ctx, list: readonly Toast[], top: number): void {
  hudPart('toasts');
  c.font = uiFont(16);
  const gap = lineH(14), first = top + 14;
  // pushed down as far as the touch buttons, they keep to the left of the highest of them
  const clear = touchActive() && first > TOUCH_FLOOR ? touchButtons().find(b => b.id === 'clear') : undefined;
  const right = clear ? clear.x - clear.r - 8 : view.w, room = Math.min(TOAST_W, right - 40);
  // over the touch buttons there is room for this many lines; the oldest messages give way, the newest is always whole
  const most = touchActive() ? Math.max(1, Math.floor((TOUCH_FLOOR - first) / gap) + 1) : 6;
  const lines: string[] = [];
  for (const n of [...list].reverse()) {
    const own = wrap(n.text, room, t => c.measureText(t).width);
    if (lines.length && lines.length + own.length > most) break;
    lines.unshift(...own);
  }
  lines.forEach((text, i) => label(c, text, right / 2, first + i * gap, { align: 'center', outline: true }));
}
