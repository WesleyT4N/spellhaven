// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { moveAxis, stick, touchActive } from '../engine/input';
import { RUNES } from '../game/data/runes';
import { MAX_RUNES, spellFor } from '../game/data/spells';
import { brewLeft } from '../game/alchemy';
import { countItem } from '../game/bag';
import { itemRow } from '../game/data/items';
import { recipeRow } from '../game/data/recipes';
import { runeKnown, spellKnown } from '../game/runes';
import type { World } from '../game/world';
import { touchDodgeButton } from './controls';
import { assetImage } from '../engine/assets';
import { bar, icon, kitSprite, label, panel } from './ui';

/** Where the rune bar sits: four slots, bottom middle. */
const SLOT_GAP = 40;
const slotX = (i: number): number => Math.round(view.w / 2) - (RUNES.length * SLOT_GAP - 6) / 2 + i * SLOT_GAP;
const SLOT_Y = H - 62;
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
    if (!touchActive()) label(c, i ? 'F' : 'Q', b.x + 3, b.y + 10, { size: 12, outline: true });
    if (id) label(c, String(countItem(world.bag, id)), b.x + QUICK - 3, b.y + QUICK - 3, { align: 'right', outline: true });
  });
  const left = brewLeft(world);
  if (left !== null) label(c, left > 0 ? hoursText(left) : 'Ready', 60, 93, { align: 'right', color: left > 0 ? 'text' : 'good' });
}

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage, s = world.spells;
  // health and mana, top left
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 42 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);
  drawPurse(c, world); // H: gold, quick slots, brew timer

  // the rune bar, bottom middle: one slot per rune key, ringed while it is in the combination; a rune not yet
  // unlocked shows an empty stone
  RUNES.forEach((rune, i) => {
    const x = slotX(i);
    if (s.combo.includes(rune.id)) panel(c, 'select_ring_30', { x: x - 2, y: SLOT_Y - 2, w: 38, h: 38 });
    panel(c, 'slot_34', { x, y: SLOT_Y, w: 34, h: 34 });
    if (runeKnown(world, rune)) icon(c, `${rune.icon}_30`, x + 2, SLOT_Y + 2);
    else icon(c, 'rune_empty_20', x + 7, SLOT_Y + 7);
  });
  // the combination so far, above the bar, in the order pressed
  for (let k = 0; k < MAX_RUNES; k++) {
    const rune = RUNES.find(r => r.id === s.combo[k]);
    icon(c, rune ? `${rune.icon}_20` : 'rune_empty_20', Math.round(view.w / 2) - 21 + k * 22, SLOT_Y - 26);
  }

  if (!touchActive()) return;
  // touch controls: the walk stick bottom left, the cast button bottom right with the dodge button beside it
  const bx = 24, by = H - 83 - 16;
  icon(c, 'touch_stick_base', bx, by);
  const axis = stick.id >= 0 ? moveAxis() : { x: 0, y: 0 };
  icon(c, 'touch_stick_knob', bx + 22 + axis.x * 14, by + 22 + axis.y * 14);
  icon(c, 'touch_cast', view.w - 61 - 24, H - 63 - 24);
  const dodge = touchDodgeButton();
  icon(c, 'touch_dodge', dodge.x, dodge.y);
}

export function drawHudText(c: Ctx, world: World): void {
  // what the combination makes, once he has cast it; a combination he has not tried keeps its secret
  const s = world.spells, spell = spellFor(s.combo);
  drawPurseText(c, world); // H
  if (s.combo.length) {
    const known = spell && spellKnown(world, spell.id);
    label(c, known ? `${spell.name}  (${spell.mana} mana)` : '? ? ?', view.w / 2, SLOT_Y - 31, { align: 'center', outline: true });
  }
  if (touchActive()) {
    // name the two touch buttons
    const dodge = touchDodgeButton();
    label(c, 'Cast', view.w - 54, H - 51, { align: 'center', outline: true });
    label(c, 'Dodge', dodge.x + 23, dodge.y + 27, { align: 'center', outline: true });
    return;
  }
  RUNES.forEach((_, i) => label(c, String(i + 1), slotX(i) + 3, SLOT_Y + 11, { size: 12, outline: true }));
  label(c, 'WASD or arrows: walk     1 2 3 4: runes     Space: cast     Shift: dodge     Q F: eat or drink     G: grimoire     E: use     B: pack     Esc: pause     M: mute', view.w / 2, H - 9, { align: 'center', outline: true });
}
