// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { moveAxis, stick, touchActive } from '../engine/input';
import { RUNES } from '../game/data/runes';
import { MAX_RUNES, spellFor } from '../game/data/spells';
import { runeKnown, spellKnown } from '../game/runes';
import type { World } from '../game/world';
import { touchDodgeButton } from './controls';
import { bar, icon, label, panel } from './ui';

/** Where the rune bar sits: four slots, bottom middle. */
const SLOT_GAP = 40;
const slotX = (i: number): number => Math.round(view.w / 2) - (RUNES.length * SLOT_GAP - 6) / 2 + i * SLOT_GAP;
const SLOT_Y = H - 62;
/** Which rune slot a point of the screen is on (0 to 3), or null. controls.ts uses it so a tap or click presses a rune. */
export function runeSlotAt(p: { x: number; y: number }): number | null {
  const i = RUNES.findIndex((_, k) => p.x >= slotX(k) && p.x < slotX(k) + 34 && p.y >= SLOT_Y && p.y < SLOT_Y + 34);
  return i < 0 ? null : i;
}

/** The menu buttons, bottom right with a keyboard: the symbol of each menu and the key that opens it. They are
 *  the same three sprites the touch controls use for their menu buttons. Keep the keys in step with controls.ts. */
const MENU_KEYS: ReadonlyArray<{ sprite: string; key: string }> = [
  { sprite: 'touch_book', key: 'G' }, { sprite: 'touch_bag', key: 'B' }, { sprite: 'touch_pause', key: 'Esc' },
];
const MENU_GAP = 40;
const menuX = (i: number): number => view.w - 10 - 31 - (MENU_KEYS.length - 1 - i) * MENU_GAP;
const MENU_Y = H - 56;
const keycapW = (key: string): number => (key.length > 3 ? 30 : key.length > 1 ? 24 : 14);
/** The play keys, bottom left with a keyboard: walk, cast, dodge, use and mute. They are hints and not menus, so
 *  they are quieter than the menu buttons: a column of bare glyphs, each with its keycap to the right, faded. */
const PLAY_KEYS: ReadonlyArray<{ sprite: string; key: string }> = [
  { sprite: 'key_walk', key: 'WASD' }, { sprite: 'key_cast', key: 'Space' }, { sprite: 'key_dodge', key: 'Shift' },
  { sprite: 'key_use', key: 'E' }, { sprite: 'key_mute', key: 'M' },
];
const PLAY_GAP = 21, PLAY_ALPHA = 0.7, PLAY_X = 8;
/** The top of a play key's row: the last row sits at the bottom of the screen. */
const playY = (i: number): number => H - 8 - (PLAY_KEYS.length - i) * PLAY_GAP;

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage, s = world.spells;
  // health and mana, top left
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 42 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);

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

  if (!touchActive()) {
    MENU_KEYS.forEach((m, i) => {
      const x = menuX(i), w = keycapW(m.key);
      icon(c, m.sprite, x, MENU_Y);
      panel(c, 'keycap', { x: x + 15 - w / 2, y: MENU_Y + 34, w, h: 12 });
    });
    c.globalAlpha = PLAY_ALPHA;
    PLAY_KEYS.forEach((k, i) => {
      const w = keycapW(k.key);
      icon(c, k.sprite, PLAY_X, playY(i));
      panel(c, 'keycap', { x: PLAY_X + 26, y: playY(i) + 5, w, h: 12 });
    });
    c.globalAlpha = 1;
    return;
  }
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
  // what the combination makes, once he has cast it; a combination he has not tried shows only its runes
  const s = world.spells, spell = spellFor(s.combo);
  if (spell && spellKnown(world, spell.id)) label(c, `${spell.name}  (${spell.mana} mana)`, view.w / 2, SLOT_Y - 31, { align: 'center', outline: true });
  if (touchActive()) {
    // name the two touch buttons
    const dodge = touchDodgeButton();
    label(c, 'Cast', view.w - 54, H - 51, { align: 'center', outline: true });
    label(c, 'Dodge', dodge.x + 23, dodge.y + 27, { align: 'center', outline: true });
    return;
  }
  // the rune keys, and the key on each menu button's keycap
  RUNES.forEach((_, i) => label(c, String(i + 1), slotX(i) + 3, SLOT_Y + 11, { size: 12, outline: true }));
  MENU_KEYS.forEach((m, i) => label(c, m.key, menuX(i) + 15.5, MENU_Y + 43, { size: 12, align: 'center' }));
  c.globalAlpha = PLAY_ALPHA;
  PLAY_KEYS.forEach((k, i) => label(c, k.key, PLAY_X + 26 + keycapW(k.key) / 2 + 0.5, playY(i) + 14, { size: 12, align: 'center' }));
  c.globalAlpha = 1;
}
