// The grimoire: every spell the mage has cast, and the hints he has been given for the ones he has not. It reads
// world.spells and changes nothing. Opened with G; any confirm or cancel key, G again, or a tap on Close shuts it.
import { H, view, type Ctx } from '../../engine/gfx';
import { RUNES } from '../../game/data/runes';
import { SPELLS } from '../../game/data/spells';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { icon, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

const ROW_H = 20;
const iconOf = (rune: string): string => `${RUNES.find(r => r.id === rune)?.icon ?? 'rune_empty'}_20`;

export class GrimoireOverlay implements Overlay {
  constructor(private world: World) {}

  private box(): Rect {
    const w = Math.min(480, view.w - 24), h = 62 + SPELLS.length * ROW_H + 34;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  private button(): Rect { const b = this.box(); return { x: b.x + b.w - 84, y: b.y + b.h - 34, w: 68, h: 24 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || ui.confirm || (ui.tap && inRect(ui.tap, this.button()))) return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    const b = this.box(), s = this.world.spells;
    panel(c, 'panel_parchment', b);
    SPELLS.forEach((spell, i) => {
      const y = b.y + 50 + i * ROW_H;
      const known = s.known.includes(spell.id);
      for (let k = 0; k < 2; k++) {
        if (known && !spell.runes[k]) continue;
        icon(c, known ? iconOf(spell.runes[k]) : 'rune_empty_20', b.x + 18 + k * 22, y);
      }
    });
    panel(c, 'button_secondary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), s = this.world.spells, btn = this.button();
    label(c, 'Grimoire', b.x + b.w / 2, b.y + 34, { size: 32, align: 'center' });
    SPELLS.forEach((spell, i) => {
      const y = b.y + 50 + i * ROW_H + 15;
      const known = s.known.includes(spell.id), hinted = s.hinted.includes(spell.id);
      label(c, known ? spell.name : '? ? ?', b.x + 68, y, { color: known ? 'text' : 'text_muted' });
      const line = known ? `${spell.about}  (${spell.mana} mana)` : hinted ? `"${spell.hint}"` : '';
      label(c, line, b.x + 150, y, { size: 12, color: 'text_muted' });
    });
    label(c, `${s.known.length} of ${SPELLS.length} spells found. Try any one or two runes.`, b.x + 18, b.y + b.h - 17, { size: 12, color: 'text_muted' });
    label(c, 'Close', btn.x + btn.w / 2, btn.y + 16, { align: 'center' });
  }
}
