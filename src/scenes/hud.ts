// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { moveAxis, stick, touchActive } from '../engine/input';
import { RUNES, type RuneRow } from '../game/data/runes';
import { MAX_RUNES, spellFor } from '../game/data/spells';
import { runeKnown, spellKnown } from '../game/runes';
import type { World } from '../game/world';
import { isPushed, touchButtons, type TouchButton } from './touch';
import { bar, icon, kit, label, panel } from './ui';

/** Where the rune bar sits: four slots, bottom middle. */
const SLOT_GAP = 40;
const slotX = (i: number): number => Math.round(view.w / 2) - (RUNES.length * SLOT_GAP - 6) / 2 + i * SLOT_GAP;
const SLOT_Y = H - 62;
/** Which rune slot a point of the screen is on (0 to 3), or null. controls.ts uses it so a tap or click presses a rune. */
export function runeSlotAt(p: { x: number; y: number }): number | null {
  const i = RUNES.findIndex((_, k) => p.x >= slotX(k) && p.x < slotX(k) + 34 && p.y >= SLOT_Y && p.y < SLOT_Y + 34);
  return i < 0 ? null : i;
}

/** Where the saved combination's slot sits when there are no touch buttons: left of the rune bar. */
const savedSlotX = (): number => slotX(0) - 46;
const runeOf = (id: string): RuneRow | undefined => RUNES.find(r => r.id === id);

/** The runes of the saved combination, small, side by side around (cx, cy). */
function drawSavedRunes(c: Ctx, world: World, cx: number, cy: number): void {
  const saved = world.spells.saved;
  saved.forEach((id, k) => {
    const rune = runeOf(id);
    if (rune) icon(c, `${rune.icon}_glyph1`, cx - saved.length * 6 + k * 12, cy - 6);
  });
}

/** One touch button: pushed in for a moment after a press. A rune button is ringed while its rune is in the combination, and grey while locked. */
function drawTouchButton(c: Ctx, world: World, b: TouchButton): void {
  const s = world.spells;
  const rune = b.id.startsWith('rune') ? RUNES[Number(b.id.slice(4))] : undefined;
  if (b.id.startsWith('rune') && !rune) return;
  const known = !rune || runeKnown(world, rune);
  const loaded = rune !== undefined && s.combo.includes(rune.id);
  const down = isPushed(b.id) ? 2 : 0;
  icon(c, !known ? 'touch_rune_locked' : loaded ? 'touch_rune_on' : b.sprite, b.x - b.r, b.y - b.r + down);
  if (rune && known) {
    const g = kit()?.sprites[`${rune.icon}_glyph2`];
    if (g) icon(c, `${rune.icon}_glyph2`, b.x - Math.floor(g.w / 2) + 1, b.y - Math.floor(g.h / 2) + down);
  }
  if (b.id === 'saved') drawSavedRunes(c, world, b.x + 1, b.y + 1 + down);
}

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage, s = world.spells, touch = touchActive();
  // health and mana, top left
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 42 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);

  // the rune bar, bottom middle: one slot per rune key, ringed while it is in the combination; a rune not yet
  // unlocked shows an empty stone. With touch buttons on screen the rune buttons take its place.
  if (!touch) {
    RUNES.forEach((rune, i) => {
      const x = slotX(i);
      if (s.combo.includes(rune.id)) panel(c, 'select_ring_30', { x: x - 2, y: SLOT_Y - 2, w: 38, h: 38 });
      panel(c, 'slot_34', { x, y: SLOT_Y, w: 34, h: 34 });
      if (runeKnown(world, rune)) icon(c, `${rune.icon}_30`, x + 2, SLOT_Y + 2);
      else icon(c, 'rune_empty_20', x + 7, SLOT_Y + 7);
    });
    // the saved combination, in its own slot beside the bar
    panel(c, 'slot_34', { x: savedSlotX(), y: SLOT_Y, w: 34, h: 34 });
    drawSavedRunes(c, world, savedSlotX() + 17, SLOT_Y + 19);
  }
  // the combination so far, above the bar, in the order pressed
  for (let k = 0; k < MAX_RUNES; k++) {
    const rune = runeOf(s.combo[k]);
    icon(c, rune ? `${rune.icon}_20` : 'rune_empty_20', Math.round(view.w / 2) - 21 + k * 22, comboY(touch));
  }

  if (!touch) return;
  // touch controls: the walk stick bottom left (it sits under the thumb while held), and the buttons on the right
  const bx = 24, by = H - 83 - 16;
  icon(c, 'touch_stick_base', bx, by);
  const axis = stick.id >= 0 ? moveAxis() : { x: 0, y: 0 };
  icon(c, 'touch_stick_knob', bx + 22 + axis.x * 14, by + 22 + axis.y * 14);
  for (const b of touchButtons()) drawTouchButton(c, world, b);
}

/** The combination strip's top: above the rune bar, or low in the middle of the screen when touch buttons replace the bar. */
const comboY = (touch: boolean): number => (touch ? H - 34 : SLOT_Y - 26);

/** The name to show for a combination: the spell it makes once he has cast it, question marks until then. */
const nameOf = (world: World, combo: string[]): string => {
  const spell = spellFor(combo);
  return spell && spellKnown(world, spell.id) ? spell.name : '? ? ?';
};

export function drawHudText(c: Ctx, world: World): void {
  // what the combination makes, once he has cast it; a combination he has not tried keeps its secret
  const s = world.spells, spell = spellFor(s.combo), touch = touchActive();
  if (s.combo.length) {
    const known = spell && spellKnown(world, spell.id);
    label(c, known ? `${spell.name}  (${spell.mana} mana)` : '? ? ?', view.w / 2, comboY(touch) - 5, { align: 'center', outline: true });
  }
  if (touch) {
    // name the buttons that are not a picture of what they do
    for (const b of touchButtons()) {
      const down = isPushed(b.id) ? 2 : 0;
      if (b.id === 'cast') label(c, 'Cast', b.x, b.y + 5 + down, { align: 'center', outline: true });
      else if (b.id === 'dodge') label(c, 'Dodge', b.x, b.y + 5 + down, { align: 'center', outline: true });
      else if (b.id === 'use') label(c, 'Use', b.x, b.y + 5 + down, { align: 'center', outline: true });
      else if (b.id === 'saved') label(c, s.saved.length ? nameOf(world, s.saved) : 'Hold: save', b.x, b.y - b.r - 4, { align: 'center', outline: true });
    }
    return;
  }
  RUNES.forEach((_, i) => label(c, String(i + 1), slotX(i) + 3, SLOT_Y + 11, { size: 12, outline: true }));
  label(c, 'R', savedSlotX() + 3, SLOT_Y + 11, { size: 12, outline: true });
  label(c, 'WASD or arrows: walk     1 2 3 4: runes     Space: cast     Shift: dodge     G: grimoire     E: use     B: pack     Esc: pause     M: mute', view.w / 2, H - 9, { align: 'center', outline: true });
}
