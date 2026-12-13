// The HUD: what is always on screen over the world. It reads the World and draws; it holds no state.
import { H, view, type Ctx } from '../engine/gfx';
import { moveAxis, stick, touchActive } from '../engine/input';
import { SPELLS } from '../game/data/spells';
import type { World } from '../game/world';
import { touchDodgeButton } from './controls';
import { bar, icon, label, panel } from './ui';

/** Which rune icon stands for each stand-in spell, by its slot in the spell table. */
const SLOT_ICONS = ['rune_ember_30', 'rune_tide_30', 'rune_root_30'];

export function drawHud(c: Ctx, world: World): void {
  const m = world.mage;
  // health and mana, top left
  panel(c, 'panel_parchment', { x: 8, y: 8, w: 126, h: 42 });
  bar(c, 'icon_heart', 'hp', 17, 16, m.hp / m.maxHp);
  bar(c, 'icon_mana_drop', 'mana', 17, 29, m.mana / m.maxMana);

  // the spell that cast casts, bottom middle (number keys pick one). Stand-ins for the rune buttons.
  SPELLS.slice(0, SLOT_ICONS.length).forEach((spell, i) => {
    const x = Math.round(view.w / 2) - 57 + i * 40, y = H - 62;
    if (spell.id === world.spells.selected) panel(c, 'select_ring_30', { x: x - 2, y: y - 2, w: 38, h: 38 });
    panel(c, 'slot_34', { x, y, w: 34, h: 34 });
    icon(c, SLOT_ICONS[i], x + 2, y + 2);
  });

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

export function drawHudText(c: Ctx): void {
  if (touchActive()) {
    // name the two touch buttons
    const dodge = touchDodgeButton();
    label(c, 'Cast', view.w - 54, H - 51, { align: 'center', outline: true });
    label(c, 'Dodge', dodge.x + 23, dodge.y + 27, { align: 'center', outline: true });
    return;
  }
  label(c, 'WASD or arrows: walk     1 2 3: pick a spell     Space: cast     Shift: dodge     E: use     B: pack     Esc: pause     M: mute', view.w / 2, H - 9, { align: 'center', outline: true });
}
