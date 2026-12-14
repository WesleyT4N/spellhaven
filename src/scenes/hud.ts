// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { moveAxis, stick, touchActive } from '../engine/input';
import { RUNES, type RuneRow } from '../game/data/runes';
import { MAX_RUNES, spellFor } from '../game/data/spells';
import { brewLeft } from '../game/alchemy';
import { BAR_SLOTS, countItem, holdingStaff } from '../game/bag';
import { heldAction } from '../game/hotbar';
import { itemRow } from '../game/data/items';
import { recipeRow } from '../game/data/recipes';
import { runeKnown, spellKnown } from '../game/runes';
import type { World } from '../game/world';
import { assetImage } from '../engine/assets';
import { drawTracker, drawTrackerText } from './requestView';
import { hintFor, walkHint, type ActionId, slotKeyFree } from './settings';
import { clearShown, isPushed, mainButtonUse, touchButtons, USE_NAME, type TouchButton } from './touch';
import { bar, icon, kit, kitSprite, label, panel } from './ui';

/**
 * Where the hotbar sits: bottom middle, under the rune bar. With touch buttons on screen it is in the same place
 * and its slots are tapped. On a narrow screen it would run under the dodge button, so there it closes up and
 * slides left to stay clear of the buttons (tests/touch.ts).
 */
const BAR = 30, BAR_Y = H - 38;
/** The left edge of the hotbar and the gap between its slots. */
export function hotbarPlace(): { x: number; gap: number } {
  const width = (gap: number): number => BAR_SLOTS * (BAR + gap) - gap;
  const centred = Math.round(view.w / 2) - Math.floor(width(3) / 2);
  if (!touchActive()) return { x: centred, gap: 3 };
  // the furthest left a touch button reaches, with its slop and a little air
  const edge = Math.min(...touchButtons().filter(b => b.y + b.hit > BAR_Y).map(b => b.x - b.hit)) - 4;
  const gap = centred + width(3) > edge && width(3) > edge - 114 ? 1 : 3;
  return { x: Math.min(centred, edge - width(gap)), gap };
}
const barX = (i: number): number => { const p = hotbarPlace(); return p.x + i * (BAR + p.gap); };
/** The box of hotbar slot i, for tests. */
export const hotbarSlot = (i: number): { x: number; y: number; w: number; h: number } => ({ x: barX(i), y: BAR_Y, w: BAR, h: BAR });
/** Which hotbar slot a point of the screen is on, or null. controls.ts uses it so a click takes that slot in hand. */
export function hotbarSlotAt(p: { x: number; y: number }): number | null {
  for (let i = 0; i < BAR_SLOTS; i++) if (p.x >= barX(i) && p.x < barX(i) + BAR && p.y >= BAR_Y && p.y < BAR_Y + BAR) return i;
  return null;
}
/** An item's icon at twice its size, centred in a box. */
function itemIcon(c: Ctx, name: string, x: number, y: number, size: number): void {
  const img = assetImage(kitSprite(name));
  if (img) c.drawImage(img, Math.round(x + size / 2 - img.width), Math.round(y + size / 2 - img.height), img.width * 2, img.height * 2);
}
/** What the action button says for the item in hand. */
const ACTION_NAME = { cast: 'Cast', place: 'Place', eat: 'Eat', drink: 'Drink' } as const;

/** Where the rune bar sits: four slots, bottom middle, above the hotbar. It shows while the staff is in hand. */
const SLOT_GAP = 40;
const slotX = (i: number): number => Math.round(view.w / 2) - (RUNES.length * SLOT_GAP - 6) / 2 + i * SLOT_GAP;
const SLOT_Y = H - 80;
/** Which rune slot a point of the screen is on (0 to 3), or null. controls.ts uses it so a tap or click presses a rune. */
export function runeSlotAt(p: { x: number; y: number }): number | null {
  const i = RUNES.findIndex((_, k) => p.x >= slotX(k) && p.x < slotX(k) + 34 && p.y >= SLOT_Y && p.y < SLOT_Y + 34);
  return i < 0 ? null : i;
}

/** The two quick-item slots, under the health and mana bars (stream H). */
const QUICK = 30;
const quickBox = (i: number): { x: number; y: number } => ({ x: 70 + i * (QUICK + 4), y: 54 });
/** Which quick slot a point of the screen is on (0 or 1), or null. controls.ts uses it so a tap or click uses that slot. */
export function quickSlotAt(p: { x: number; y: number }): number | null {
  for (let i = 0; i < 2; i++) { const b = quickBox(i); if (p.x >= b.x && p.x < b.x + QUICK && p.y >= b.y && p.y < b.y + QUICK) return i; }
  return null;
}
/** "2:10" for 130 game minutes. */
const hoursText = (minutes: number): string => `${Math.floor(minutes / 60)}:${String(Math.ceil(minutes) % 60).padStart(2, '0')}`;

/** Gold, the quick slots and the brew timer: the part of the HUD that belongs to the store and the bench (stream H). */
function drawPurse(c: Ctx, world: World): void {
  panel(c, 'panel_parchment_flat', { x: 8, y: 54, w: 58, h: 20 });
  icon(c, 'icon_coin', 15, 61);
  world.tower.quick.forEach((id, i) => {
    const b = quickBox(i), row = id ? itemRow(id) : undefined;
    panel(c, 'slot_34', { x: b.x, y: b.y, w: QUICK, h: QUICK });
    if (!row) return;
    // an item that has run out stays in its slot, faded, until more turn up
    if (countItem(world.bag, row.id) < 1) c.globalAlpha = 0.35;
    const img = assetImage(kitSprite(row.icon));
    if (img) c.drawImage(img, Math.round(b.x + QUICK / 2 - img.width), Math.round(b.y + QUICK / 2 - img.height), img.width * 2, img.height * 2);
    c.globalAlpha = 1;
  });
  const brew = world.tower.brew, makes = brew ? itemRow(recipeRow(brew.recipe)?.makes ?? '') : undefined;
  if (brew && makes) {
    panel(c, 'panel_parchment_flat', { x: 8, y: 78, w: 58, h: 20 });
    icon(c, makes.icon, 13, 82);
  }
}
function drawPurseText(c: Ctx, world: World): void {
  label(c, String(world.progress.gold), 60, 69, { align: 'right' });
  world.tower.quick.forEach((id, i) => {
    const b = quickBox(i);
    if (!touchActive()) label(c, hintFor(i ? 'quick1' : 'quick0'), b.x + 3, b.y + 10, { size: 12, outline: true });
    if (id) label(c, String(countItem(world.bag, id)), b.x + QUICK - 3, b.y + QUICK - 3, { align: 'right', outline: true });
  });
  const left = brewLeft(world);
  if (left !== null) label(c, left > 0 ? hoursText(left) : 'Ready', 60, 93, { align: 'right', color: left > 0 ? 'text' : 'good' });
}

/** The menu buttons, with a keyboard: a column of small round buttons bottom right, each the symbol of a menu with
 *  the key that opens it on a keycap to its left. The keys written here are the player's own (settings.ts). */
const MENU_KEYS: ReadonlyArray<{ sprite: string; key: () => string }> = [
  { sprite: 'menu_book', key: () => hintFor('grimoire') }, { sprite: 'menu_bag', key: () => hintFor('bag') },
  { sprite: 'menu_requests', key: () => hintFor('requests') }, { sprite: 'menu_pause', key: () => 'Esc' },
];
const MENU_GAP = 26, MENU_W = 21;
const menuX = (): number => view.w - 8 - MENU_W;
const menuY = (i: number): number => H - 6 - (MENU_KEYS.length - i) * MENU_GAP;
const keycapW = (key: string): number => (key.length > 3 ? 30 : key.length > 1 ? 24 : 14);
/** The play keys, bottom left with a keyboard: walk, cast, dodge, aim lock and use. They are hints and not menus, so
 *  they are quieter than the menu buttons: a column of small bare glyphs, each with its key written to the right with no keycap round it, faded. */
const ALL_PLAY_KEYS: ReadonlyArray<{ sprite: string; key: () => string; when?: (world: World) => boolean }> = [
  // the clear key is listed only while there are runes to clear
  { sprite: 'key_clear', key: () => hintFor('clear'), when: clearShown },
  { sprite: 'key_walk', key: walkHint }, { sprite: 'key_cast', key: () => hintFor('cast') }, { sprite: 'key_dodge', key: () => hintFor('dodge') },
  { sprite: 'key_lock', key: () => hintFor('lock') }, { sprite: 'key_use', key: () => hintFor('interact') },
];
const playKeys = (world: World): typeof ALL_PLAY_KEYS => ALL_PLAY_KEYS.filter(k => !k.when || k.when(world));
const PLAY_GAP = 13, PLAY_ALPHA = 0.7, PLAY_X = 8;
/** The top of a play key's row: the last row sits at the bottom of the screen. */
const playY = (i: number, n: number): number => H - 8 - (n - i) * PLAY_GAP;

const runeOf = (id: string): RuneRow | undefined => RUNES.find(r => r.id === id);

/** One touch button: pushed in for a moment after a press. A rune button is ringed while its rune is in the combination, and grey while locked. */
function drawTouchButton(c: Ctx, world: World, b: TouchButton): void {
  const s = world.spells;
  const rune = b.id.startsWith('rune') ? RUNES[Number(b.id.slice(4))] : undefined;
  if (b.id.startsWith('rune') && !rune) return;
  const staff = holdingStaff(world);
  const known = !rune || runeKnown(world, rune);
  const loaded = rune !== undefined && s.combo.includes(rune.id);
  const down = isPushed(b.id) ? 2 : 0;
  if (b.id === 'clear' && !clearShown(world)) return;
  // the aim lock button is lit while he is locked onto something, and the big button is green while it is the use button
  const sprite = b.id === 'lock' && world.mage.lock !== null ? 'touch_lock_on' : b.id === 'cast' && mainButtonUse(world) ? 'touch_act' : b.sprite;
  // without the staff in hand the runes are out of reach: their buttons go dark
  icon(c, !known || (rune && !staff) ? 'touch_rune_locked' : loaded ? 'touch_rune_on' : sprite, b.x - b.r, b.y - b.r + down);
  if (rune && known && staff) {
    const g = kit()?.sprites[`${rune.icon}_glyph2`];
    if (g) icon(c, `${rune.icon}_glyph2`, b.x - Math.floor(g.w / 2) + 1, b.y - Math.floor(g.h / 2) + down);
  }
}

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage, s = world.spells, touch = touchActive();
  // health and mana, top left
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 42 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);
  drawPurse(c, world); // H: gold, quick slots, brew timer
  // the requests he has taken, top right
  drawTracker(c, world);

  // the rune bar, bottom middle: one slot per rune key, ringed while it is in the combination; a rune not yet
  // unlocked shows an empty stone. With touch buttons on screen the rune buttons take its place.
  const staff = holdingStaff(world);
  // the hotbar, under it: the slot in hand is ringed. It is the same bar with a keyboard and on a touch screen
  world.bag.bar.forEach((id, i) => {
    const x = barX(i), row = id ? itemRow(id) : undefined;
    if (i === world.bag.held) panel(c, 'select_ring_30', { x: x - 2, y: BAR_Y - 2, w: BAR + 4, h: BAR + 4 });
    panel(c, 'slot_34', { x, y: BAR_Y, w: BAR, h: BAR });
    if (row) itemIcon(c, row.icon, x, BAR_Y, BAR);
  });
  if (!touch && staff) {
    RUNES.forEach((rune, i) => {
      const x = slotX(i);
      if (s.combo.includes(rune.id)) panel(c, 'select_ring_30', { x: x - 2, y: SLOT_Y - 2, w: 38, h: 38 });
      panel(c, 'slot_34', { x, y: SLOT_Y, w: 34, h: 34 });
      if (runeKnown(world, rune)) icon(c, `${rune.icon}_30`, x + 2, SLOT_Y + 2);
      else icon(c, 'rune_empty_20', x + 7, SLOT_Y + 7);
    });
  }
  // the combination so far, above the bar, in the order pressed
  for (let k = 0; staff && k < MAX_RUNES; k++) {
    const rune = runeOf(s.combo[k]);
    icon(c, rune ? `${rune.icon}_20` : 'rune_empty_20', comboX(touch) - 21 + k * 22, comboY(touch));
  }

  if (!touch) {
    MENU_KEYS.forEach((m, i) => {
      const w = keycapW(m.key());
      icon(c, m.sprite, menuX(), menuY(i));
      panel(c, 'keycap', { x: menuX() - 3 - w, y: menuY(i) + 5, w, h: 12 });
    });
    c.globalAlpha = PLAY_ALPHA;
    playKeys(world).forEach((k, i, all) => icon(c, k.sprite, PLAY_X, playY(i, all.length)));
    c.globalAlpha = 1;
    return;
  }
  // touch controls: the walk stick bottom left (it sits under the thumb while held), and the buttons on the right
  const bx = 24, by = H - 83 - 16;
  icon(c, 'touch_stick_base', bx, by);
  const axis = stick.id >= 0 ? moveAxis() : { x: 0, y: 0 };
  icon(c, 'touch_stick_knob', bx + 22 + axis.x * 14, by + 22 + axis.y * 14);
  for (const b of touchButtons()) drawTouchButton(c, world, b);
}

/** The combination strip: above the rune bar, or just above the hotbar when touch buttons replace the rune bar. */
const comboY = (touch: boolean): number => (touch ? BAR_Y - 26 : SLOT_Y - 26);
/** Its middle: the middle of the screen, or of the hotbar where that has slid aside. */
const comboX = (touch: boolean): number => (touch ? Math.round((barX(0) + barX(BAR_SLOTS - 1) + BAR) / 2) : Math.round(view.w / 2));

export function drawHudText(c: Ctx, world: World): void {
  // what the combination makes, once he has cast it; a combination he has not tried shows only its runes
  const s = world.spells, spell = spellFor(s.combo), touch = touchActive();
  drawPurseText(c, world); // H
  drawTrackerText(c, world);
  const staff = holdingStaff(world), act = heldAction(world);
  if (staff && spell && spellKnown(world, spell.id)) label(c, `${spell.name}  (${spell.mana} mana)`, comboX(touch), comboY(touch) - 5, { align: 'center', outline: true });
  // the hotbar: how many of each
  world.bag.bar.forEach((id, i) => {
    if (id && itemRow(id)?.hold !== 'staff') label(c, String(countItem(world.bag, id)), barX(i) + BAR - 3, BAR_Y + BAR - 3, { align: 'right', outline: true });
  });
  if (touch) {
    // name the buttons that are not a picture of what they do. The big one says what a press will do: the thing
    // in front of him to talk to or use, or else what the item in hand does
    const use = mainButtonUse(world);
    for (const b of touchButtons()) {
      const down = isPushed(b.id) ? 2 : 0;
      if (b.id === 'cast') label(c, use ? USE_NAME[use] : act ? ACTION_NAME[act] : '', b.x, b.y + 5 + down, { align: 'center', outline: true });
      else if (b.id === 'dodge') label(c, 'Dodge', b.x, b.y + 5 + down, { align: 'center', outline: true });
    }
    return;
  }
  // each slot's number key, the keys that step along it, and what is in hand when it is not the staff
  c.globalAlpha = PLAY_ALPHA;
  for (let i = 0; i < BAR_SLOTS; i++) if (slotKeyFree(i)) label(c, String(i + 1), barX(i) + 3, BAR_Y + 10, { size: 12, outline: true });
  label(c, hintFor('barLast'), barX(0) - 6, BAR_Y + 19, { size: 12, align: 'right', outline: true });
  label(c, hintFor('barNext'), barX(BAR_SLOTS - 1) + BAR + 6, BAR_Y + 19, { size: 12, outline: true });
  c.globalAlpha = 1;
  const held = itemRow(world.bag.bar[world.bag.held] ?? '');
  if (held && act && !staff) label(c, `${held.name}  (${hintFor('cast')}: ${ACTION_NAME[act].toLowerCase()})`, view.w / 2, BAR_Y - 8, { align: 'center', outline: true });
  // the rune keys, and the key on each menu button's keycap
  if (staff) RUNES.forEach((_, i) => label(c, hintFor(`rune${i}` as ActionId), slotX(i) + 3, SLOT_Y + 11, { size: 12, outline: true }));
  MENU_KEYS.forEach((m, i) => label(c, m.key(), menuX() - 3 - keycapW(m.key()) / 2 + 0.5, menuY(i) + 14, { size: 12, align: 'center' }));
  c.globalAlpha = PLAY_ALPHA;
  playKeys(world).forEach((k, i, all) => label(c, k.key(), PLAY_X + 15, playY(i, all.length) + 9, { size: 12, outline: true }));
  c.globalAlpha = 1;
}
