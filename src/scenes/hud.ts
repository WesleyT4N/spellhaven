// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { fingersDown, moveAxis, stick, touchActive } from '../engine/input';
import { RUNES, type RuneRow } from '../game/data/runes';
import { SHAPE_IDS, shapeRow, type ShapeId } from '../game/data/spells';
import { brewLeft } from '../game/alchemy';
import { BAR_SLOTS, countItem, holdingStaff } from '../game/bag';
import { heldAction } from '../game/hotbar';
import { itemRow } from '../game/data/items';
import { recipeRow } from '../game/data/recipes';
import { runeKnown, runeSlots, shapeKnown, shapeSet, spellKnown, spellPressed } from '../game/runes';
import { manaCost } from '../game/skills';
import { levelFill, levelOf, skillPoints } from '../game/progress';
import type { World } from '../game/world';
import { hintFor, walkHint, RUNE_ACTIONS, SHAPE_ACTIONS, slotKeyFree } from './settings';
import { hudPart } from './hudParts';
import { BAR, BAR_Y, STICK, hotbarSlot, QUICK, QUICK_Y, quickSlot, RUNE_Y, runeSlot, shapeSlot } from './layout';
import { liftablePiece } from '../game/furniture';
import { castHeld, clearShown, FLICKS, flickCast, isPushed, mainButtonUse, touchButtonAt, touchButtons, USE_NAME, type TouchButton } from './touch';
import { bar, fitSize, icon, iconCentred, kit, kitColor, label, panel, uiFont, xpBar } from './ui';
import { roughMinutes } from '../game/calendar';
import { must } from '../must';

/** What the action button says for the item in hand. */
const ACTION_NAME = { cast: 'Cast', place: 'Place', eat: 'Eat', drink: 'Drink' } as const;

// Where the bars sit is layout.ts's to say; these are short names for drawing at those places.
const barX = (i: number): number => hotbarSlot(i).x, slotX = (i: number): number => runeSlot(i).x, quickBox = quickSlot, SLOT_Y = RUNE_Y;
/** "2:10" for 130 game minutes, and for 121: time left is shown in ten-minute steps, rounded up, as the clock is. */
function hoursText(minutes: number): string {
  const m = roughMinutes(minutes);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

/** The top of the gold box, under the health, mana and XP box (the quick slots line up with it, layout.ts). */
const PURSE_Y = QUICK_Y;

/** Gold, the quick slots and the brew timer: the part of the HUD that belongs to the store and the bench (stream H). */
function drawPurse(c: Ctx, world: World): void {
  hudPart('gold');
  panel(c, 'panel_parchment_flat', { x: 8, y: PURSE_Y, w: 58, h: 20 });
  icon(c, 'icon_coin', 15, PURSE_Y + 7);
  hudPart('quick slots');
  world.tower.quick.forEach((id, i) => {
    const b = quickBox(i), row = id ? itemRow(id) : undefined;
    panel(c, 'slot_34', { x: b.x, y: b.y, w: QUICK, h: QUICK });
    if (!row) return;
    // an item that has run out stays in its slot, faded, until more turn up
    if (countItem(world.bag, row.id) < 1) c.globalAlpha = 0.35;
    iconCentred(c, row.icon, b.x + QUICK / 2, b.y + QUICK / 2, 2);
    c.globalAlpha = 1;
  });
  const brew = world.tower.brew, makes = brew ? itemRow(recipeRow(brew.recipe)?.makes ?? '') : undefined;
  if (brew && makes) {
    hudPart('brew');
    panel(c, 'panel_parchment_flat', { x: 8, y: PURSE_Y + 24, w: 58, h: 20 });
    icon(c, makes.icon, 13, PURSE_Y + 28);
  }
}
/** What is written in one of the two small panels at the left, right of its icon: smaller if it would run into it. */
const smallLabel = (c: Ctx, text: string, y: number, color: string): void => label(c, text, 60, y, { align: 'right', color, size: fitSize(c, text, 32, 16) });
function drawPurseText(c: Ctx, world: World): void {
  hudPart('gold');
  smallLabel(c, String(world.progress.gold), PURSE_Y + 15, 'text');
  hudPart('quick slots');
  world.tower.quick.forEach((id, i) => {
    const b = quickBox(i);
    if (!touchActive()) label(c, hintFor(i ? 'quick1' : 'quick0'), b.x + 3, b.y + 10, { size: 12, outline: true });
    if (id) label(c, String(countItem(world.bag, id)), b.x + QUICK - 3, b.y + QUICK - 3, { align: 'right', outline: true });
  });
  const left = brewLeft(world);
  hudPart('brew');
  if (left !== null) smallLabel(c, left > 0 ? hoursText(left) : 'Ready', PURSE_Y + 39, left > 0 ? 'text' : 'good');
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

/** The XP bar's row in the top left box. */
const XP_Y = 42;
/** Where the count of skill points goes on the touch grimoire button: its top right. */
const bookTouch = (): { x: number; y: number } | null => { const b = touchButtons().find(t => t.id === 'grimoire'); return b ? { x: b.x + b.r - 2, y: b.y - b.r + 6 } : null; };

const runeOf = (id: string | undefined): RuneRow | undefined => RUNES.find(r => r.id === id);

/** What the aim lock button says while it is for the furniture (a word then stands on it in place of its picture), or nothing. */
const lockName = (world: World): string => (world.tower.held ? 'Turn' : liftablePiece(world) ? 'Lift' : '');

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
  hudPart(`button ${b.id}`);
  // the aim lock button is lit while he is locked onto something, and the big button is green while it is the use button
  const sprite = b.id === 'lock' && lockName(world) ? 'touch_rune' : b.id === 'lock' && world.mage.lock !== null ? 'touch_lock_on' : b.id === 'cast' && mainButtonUse(world) ? 'touch_act' : b.sprite;
  // without the staff in hand the runes are out of reach: their buttons go dark
  icon(c, !known || (rune && !staff) ? 'touch_rune_locked' : loaded ? 'touch_rune_on' : sprite, b.x - b.r, b.y - b.r + down);
  if (rune && known && staff) {
    const g = kit()?.sprites[`${rune.icon}_glyph2`];
    if (g) icon(c, `${rune.icon}_glyph2`, b.x - Math.floor(g.w / 2) + 1, b.y - Math.floor(g.h / 2) + down);
  }
}

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage, s = world.spells, touch = touchActive();
  // health, mana and XP, top left. The XP bar fills toward the next level; its level number is written where the icon goes
  hudPart('health');
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 55 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);
  xpBar(c, 17, XP_Y + 2, levelFill(world.progress.xp));
  drawPurse(c, world); // H: gold, quick slots, brew timer

  // the spell bar, bottom middle: one slot per rune key, ringed while it is in the combination, then one per shape
  // key, ringed while it is the shape cast would use; a rune or shape not learned yet shows an empty stone. With touch
  // buttons on screen the rune buttons and the flick fan take its place.
  const staff = holdingStaff(world), shape = shapeSet(world);
  hudPart('hotbar');
  // the hotbar, under it: the slot in hand is ringed. It is the same bar with a keyboard and on a touch screen
  world.bag.bar.forEach((id, i) => {
    const x = barX(i), row = id ? itemRow(id) : undefined;
    if (i === world.bag.held) panel(c, 'select_ring_30', { x: x - 2, y: BAR_Y - 2, w: BAR + 4, h: BAR + 4 });
    panel(c, 'slot_34', { x, y: BAR_Y, w: BAR, h: BAR });
    if (row) iconCentred(c, row.icon, x + BAR / 2, BAR_Y + BAR / 2, 2);
  });
  if (!touch && staff) {
    hudPart('spell bar');
    RUNES.forEach((rune, i) => {
      const x = slotX(i);
      if (s.combo.includes(rune.id)) panel(c, 'select_ring_30', { x: x - 2, y: SLOT_Y - 2, w: 38, h: 38 });
      panel(c, 'slot_34', { x, y: SLOT_Y, w: 34, h: 34 });
      if (runeKnown(world, rune)) icon(c, `${rune.icon}_30`, x + 2, SLOT_Y + 2);
      else icon(c, 'rune_empty_20', x + 7, SLOT_Y + 7);
    });
    SHAPE_IDS.forEach((id, i) => {
      const b = shapeSlot(i);
      if (id === shape) panel(c, 'select_ring_30', { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
      panel(c, 'slot_34', b);
      iconCentred(c, shapeKnown(world, id) ? `shape_${id}` : 'rune_empty_20', b.x + b.w / 2, b.y + b.h / 2);
    });
  }
  // the spell so far, above the bar, as a sum: one stone per rune slot he has, in the order pressed, and then the
  // slot of its shape, faint while he has not learned it
  const slots = runeSlots(world);
  hudPart('spell');
  for (let k = 0; staff && k < slots; k++) {
    const rune = runeOf(s.combo[k]);
    icon(c, rune ? `${rune.icon}_20` : 'rune_empty_20', comboAt(k, slots, touch), comboY(touch));
  }
  if (staff) {
    const x = comboAt(slots, slots, touch), y = comboY(touch) - 3;
    panel(c, 'slot_34', { x, y, w: COMBO_SHAPE, h: COMBO_SHAPE });
    if (shape && !shapeKnown(world, shape)) c.globalAlpha = 0.35;
    if (shape) iconCentred(c, `shape_${shape}`, x + COMBO_SHAPE / 2, y + COMBO_SHAPE / 2);
    c.globalAlpha = 1;
  }

  if (!touch) {
    hudPart('menu buttons');
    MENU_KEYS.forEach((m, i) => {
      const w = keycapW(m.key());
      icon(c, m.sprite, menuX(), menuY(i));
      panel(c, 'keycap', { x: menuX() - 3 - w, y: menuY(i) + 5, w, h: 12 });
    });
    hudPart('play keys');
    c.globalAlpha = PLAY_ALPHA;
    playKeys(world).forEach((k, i, all) => icon(c, k.sprite, PLAY_X, playY(i, all.length)));
    c.globalAlpha = 1;
    return;
  }
  // touch controls: the walk stick bottom left (it sits under the thumb while held), and the buttons on the right
  const { x: bx, y: by } = STICK;
  hudPart('stick');
  icon(c, 'touch_stick_base', bx, by);
  const axis = stick.id >= 0 ? moveAxis() : { x: 0, y: 0 };
  icon(c, 'touch_stick_knob', bx + 22 + axis.x * 14, by + 22 + axis.y * 14);
  for (const b of touchButtons()) drawTouchButton(c, world, b);
}

/** The strip of the spell so far: above the spell bar, or just above the hotbar when touch buttons replace the bar. */
const comboY = (touch: boolean): number => (touch ? BAR_Y - 26 : SLOT_Y - 26);
/** Its middle: the middle of the screen, or of the hotbar where that has slid aside. */
const comboX = (touch: boolean): number => (touch ? Math.round((barX(0) + barX(BAR_SLOTS - 1) + BAR) / 2) : Math.round(view.w / 2));

/** How wide the strip's stones and its shape slot are, and the room between two of them, where a plus goes. */
const COMBO_STONE = 20, COMBO_SHAPE = 26, COMBO_GAP = 12;
/** The left edge of the strip's stone k, or of its shape slot (the one after the last stone). */
const comboAt = (k: number, slots: number, touch: boolean): number =>
  comboX(touch) - (slots * (COMBO_STONE + COMBO_GAP) + COMBO_SHAPE) / 2 + k * (COMBO_STONE + COMBO_GAP);

/** The line over the combination. On a touch screen it keeps between the stick and the dodge button: moved over, and written smaller if it must be. */
function spellLine(c: Ctx, text: string, touch: boolean): void {
  const y = comboY(touch) - 7;
  if (!touch) { label(c, text, comboX(touch), y, { align: 'center', outline: true }); return; }
  const dodge = must(touchButtons().find(b => b.id === 'dodge'), 'the dodge button');
  const left = STICK.x + STICK.w + 5, right = dodge.x - dodge.r - 5, size = fitSize(c, text, right - left, 16);
  c.font = uiFont(size);
  const half = c.measureText(text).width / 2;
  label(c, text, Math.max(left + half, Math.min(right - half, comboX(touch))), y, { align: 'center', outline: true, size });
}

export function drawHudText(c: Ctx, world: World): void {
  // what the runes and shape make, once he has cast it; a spell he has not tried shows only its runes and the shape pressed
  const s = world.spells, spell = spellPressed(world), touch = touchActive();
  hudPart('health');
  label(c, String(levelOf(world.progress.xp)), 22, XP_Y + 9, { size: 12, align: 'center', color: 'highlight', outline: true });
  // skill points waiting to be spent: their count by the grimoire's button, which opens on the skill tree
  const points = skillPoints(world.progress);
  if (points > 0) {
    hudPart(touch ? 'button grimoire' : 'menu buttons');
    const at = touch ? bookTouch() : { x: menuX() + MENU_W - 1, y: menuY(0) + 6 };
    if (at) label(c, `+${points}`, at.x, at.y, { size: 12, align: 'center', color: 'highlight', outline: true });
  }
  drawPurseText(c, world); // H
  const staff = holdingStaff(world), act = heldAction(world);
  hudPart('spell');
  // a plus after each stone of the strip
  if (staff) for (let k = 1, slots = runeSlots(world); k <= slots; k++) label(c, '+', comboAt(k, slots, touch) - COMBO_GAP / 2, comboY(touch) + 15, { align: 'center', outline: true });
  if (staff && spell && spellKnown(world, spell.id)) spellLine(c, `${spell.name}  (${manaCost(world, spell.mana)} mana)`, touch);
  else if (staff && s.shape && (!s.spent || s.reshaped)) spellLine(c, shapeRow(s.shape).name, touch);
  // the hotbar: how many of each
  hudPart('hotbar');
  world.bag.bar.forEach((id, i) => {
    if (id && itemRow(id)?.hold !== 'staff') label(c, String(countItem(world.bag, id)), barX(i) + BAR - 3, BAR_Y + BAR - 3, { align: 'right', outline: true });
  });
  if (touch) {
    // name the buttons that are not a picture of what they do. The big one says what a press will do: the thing
    // in front of him to talk to or use, or else what the item in hand does
    const use = mainButtonUse(world);
    for (const b of touchButtons()) {
      const down = isPushed(b.id) ? 2 : 0;
      hudPart(`button ${b.id}`);
      if (b.id === 'cast') label(c, use ? USE_NAME[use] : act ? ACTION_NAME[act] : '', b.x, b.y + 5 + down, { align: 'center', outline: true });
      // with a piece of furniture in the air (furniture.ts) dodge sends it back and aim lock turns it; aim lock also lifts one in reach
      else if (b.id === 'dodge') label(c, world.tower.held ? 'Back' : 'Dodge', b.x, b.y + 5 + down, { align: 'center', outline: true });
      else if (b.id === 'lock' && lockName(world)) label(c, lockName(world), b.x, b.y + 5 + down, { align: 'center', outline: true });
    }
    // a finger held on the cast button with runes pressed: a fan of the shapes it can be flicked to, each a
    // picture the way it goes. Once the finger has slid far enough to pick one, that one is lit and the others
    // fade; slid a way with no shape, all of them fade (let go there, nothing is cast)
    for (const f of fingersDown()) {
      const b = touchButtonAt(f);
      if (!b || b.id !== 'cast' || !castHeld(f.id)) continue;
      hudPart('flick fan');
      flickFan(c, world, b, flickCast(f.dx, f.dy), act ? ACTION_NAME[act] : '');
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
  hudPart('spell');
  if (held && act && !staff) label(c, `${held.name}  (${hintFor('cast')}: ${ACTION_NAME[act].toLowerCase()})`, view.w / 2, BAR_Y - 8, { align: 'center', outline: true });
  // the rune and shape keys, and the key on each menu button's keycap
  hudPart('spell bar');
  if (staff) {
    RUNES.forEach((_, i) => label(c, hintFor(must(RUNE_ACTIONS[i], 'a rune key')), slotX(i) + 3, SLOT_Y + 11, { size: 12, outline: true }));
    SHAPE_IDS.forEach((_, i) => { const b = shapeSlot(i); label(c, hintFor(must(SHAPE_ACTIONS[i], 'a shape key')), b.x + 3, b.y + 10, { size: 12, outline: true }); });
  }
  hudPart('menu buttons');
  MENU_KEYS.forEach((m, i) => label(c, m.key(), menuX() - 3 - keycapW(m.key()) / 2 + 0.5, menuY(i) + 14, { size: 12, align: 'center' }));
  hudPart('play keys');
  c.globalAlpha = PLAY_ALPHA;
  playKeys(world).forEach((k, i, all) => label(c, k.key(), PLAY_X + 15, playY(i, all.length) + 9, { size: 12, outline: true }));
  c.globalAlpha = 1;
}

/** The fan's bubbles: their radius, and how far their middles sit past the rune button's edge (game pixels). Far
 *  enough apart that neighbours 45 degrees apart do not touch, with room under each for its name. */
const BUBBLE_R = 26, FAN_OUT = 94;
/** How much bigger the bubble the finger leans toward is. */
const LIT_GROW = 1.2;

/**
 * The flick fan of the held cast button: a dark disc that sinks the other buttons, and a round bubble for each
 * shape with its picture and its name, each the way its flick goes. The fan keeps its directions but slides in
 * from the screen's edges so every bubble shows whole. A shape he has not learned yet (lessons.ts) is faint.
 * `name` is what the button says.
 */
function flickFan(c: Ctx, world: World, b: TouchButton, aim: ShapeId | 'own' | null, name: string): void {
  const out = b.r + FAN_OUT, edge = BUBBLE_R * LIT_GROW + 4;
  const reach = (f: (a: number) => number): number => Math.max(0, ...FLICKS.map(w => f(w.deg * Math.PI / 180))) * out;
  const ox = Math.min(b.x, view.w - edge - reach(Math.cos)), oy = Math.max(b.y, edge + reach(Math.sin));
  c.save();
  c.globalAlpha = 0.62; c.fillStyle = kitColor('ink');
  c.beginPath(); c.arc(ox, oy, out + 40, 0, Math.PI * 2); c.fill();
  c.restore();
  // the held button again, over the disc, pressed in
  icon(c, b.sprite, b.x - b.r, b.y - b.r + 2);
  label(c, name, b.x, b.y + 7, { align: 'center', outline: true });
  for (const way of FLICKS) {
    const learned = world.spells.shapes.includes(way.shape);
    const look = !learned ? 'unknown' : aim === 'own' ? 'shown' : aim === way.shape ? 'lit' : 'faded';
    const a = way.deg * Math.PI / 180, x = ox + Math.cos(a) * out, y = oy - Math.sin(a) * out;
    const r = BUBBLE_R * (look === 'lit' ? LIT_GROW : 1);
    c.save();
    c.globalAlpha = look === 'unknown' ? 0.35 : look === 'faded' ? 0.7 : 1;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = kitColor(look === 'lit' ? 'wood' : 'parchment'); c.fill();
    c.lineWidth = 2; c.strokeStyle = kitColor('ink'); c.stroke();
    if (look === 'lit') { c.beginPath(); c.arc(x, y, r + 3, 0, Math.PI * 2); c.strokeStyle = kitColor('highlight'); c.stroke(); }
    iconCentred(c, `shape_${way.shape}`, x, y);
    c.restore();
    // the name on a solid dark tab, so the buttons under the fan never show through it; faint letters for a shape
    // not learned yet
    const name = shapeRow(way.shape).name;
    c.font = uiFont(16);
    const tw = Math.ceil(c.measureText(name).width) + 8;
    c.fillStyle = kitColor('ink');
    c.beginPath(); c.roundRect(Math.round(x - tw / 2), Math.round(y + r + 1), tw, 15, 4); c.fill();
    c.globalAlpha = look === 'unknown' ? 0.5 : 1;
    label(c, name, x, y + r + 12, { align: 'center', color: look === 'lit' ? 'highlight' : 'cream' });
    c.globalAlpha = 1;
  }
}
