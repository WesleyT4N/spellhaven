// Toasts: short lines of text that appear at the top of the screen for a moment when something worth telling the
// player happens (a fizzle, a new spell, a rune unlocking). The list belongs to the play scene, like the effects:
// it is not part of the World and is not saved. Another system adds its own lines to toastFor. (notes.ts is the pickup
// notes that float over the world.)
import { view, type Ctx } from '../engine/gfx';
import { STEP_HZ } from '../game/clock';
import { itemRow } from '../game/data/items';
import { recipeRow } from '../game/data/recipes';
import { RUNES } from '../game/data/runes';
import { TWIN_RUNES } from '../game/data/skills';
import { shapeRow, spellRow } from '../game/data/spells';
import type { GameEvent } from '../game/events';
import { line, withTown } from '../game/script';
import { upgradeRow } from '../game/data/upgrades';
import { wardRow } from '../game/data/wards';
import { MAKE_REFUSED, PLACE_REFUSED } from './overlays/craft';
import { nameOfVillager, rewardLine } from './requestText';
import { requestTitle } from './requestView';
import { label } from './ui';

export interface Toast { text: string; t: number }

/** How long a toast stays, in steps, and the most shown at once. */
const TOAST_STEPS = 3 * STEP_HZ, MAX_TOASTS = 3;

/** The line an event puts on screen, if any. */
export function toastFor(e: GameEvent): string | null {
  if (e.type === 'spell-fizzled') return e.reason === 'empty' ? 'Press a rune first, then cast.' : e.reason === 'mana' ? 'Not enough mana.' : e.reason === 'shape' ? 'You have not learned that shape yet.' : 'The runes fizzle.';
  if (e.type === 'shape-refused') return 'You have not learned that shape yet.';
  if (e.type === 'shape-learned') return `New shape: ${shapeRow(e.shape).name}.`;
  if (e.type === 'spell-discovered') return `New spell: ${spellRow(e.spell).name}.`;
  if (e.type === 'spell-hinted') return 'A hint was written in your grimoire.';
  if (e.type === 'rune-locked') return 'That rune is still dark.';
  if (e.type === 'level-up') return `Level ${e.level}!`;
  if (e.type === 'skill-learned' && e.skill === TWIN_RUNES) return 'Your staff holds two runes now.';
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
  if (e.type === 'barrier-broken') return 'A barrier dome has been broken through!';
  if (e.type === 'act-refused' && e.act === 'place') return PLACE_REFUSED[e.reason] ?? null;
  if (e.type === 'act-refused' && e.act === 'lift') return e.reason === 'busy' ? 'The dome will not come down tonight.' : 'There is no defense beside you.';
  // the growing town: a load of stone, stones laid, the travellers, and what a woken building does for him
  if (e.type === 'stones-came') return line('growth.stones');
  if (e.type === 'site-opened') return line(`growth.laid.${e.building}`);
  if (e.type === 'travellers-came') return line('growth.travellers');
  if (e.type === 'building-woke') return e.boon === 'way' ? line(`growth.way.${e.element}`) : e.boon === 'bath' && e.element === 'water' ? null : line(`growth.woke.${e.boon}`);
  if (e.type === 'bathed') return line('growth.bathed');
  if (e.type === 'patch-cleared') return e.left === 0 ? line('growth.hill') : null;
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

/** `lower`: start that many pixels further down (a boss's bar stands where the first lines would go). */
export function drawToasts(c: Ctx, list: readonly Toast[], lower = 0): void {
  list.forEach((n, i) => label(c, n.text, view.w / 2, 70 + lower + i * 16, { align: 'center', outline: true }));
}
