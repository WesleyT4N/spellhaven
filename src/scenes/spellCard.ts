// The spell being made, as one small card: its ground takes the colours of the elements pressed (one colour, or two
// split on a slant), the shape cast would use is drawn on it, and a gem hangs from its foot for each rune the staff
// holds, with the element's pip in it once pressed. The HUD draws it with a keyboard and on a touch screen alike.
import type { Ctx } from '../engine/gfx';
import { RUNES } from '../game/data/runes';
import { runeSlots, shapeKnown, shapeSet } from '../game/runes';
import type { World } from '../game/world';
import { CARD } from './layout';
import { elementPip } from './monsterView';
import { iconCentred, kitColor, panel, type Rect } from './ui';

/** How thick the wood of the card's frame is, and how far apart its gems hang. */
const WOOD = 4, GEM_GAP = 15;
/** How far the slant between two colours leans, from the middle of the card's top to that of its foot. */
const SLANT = 5;

export function drawSpellCard(c: Ctx, world: World, at: Rect): void {
  const { combo } = world.spells, shape = shapeSet(world), slots = runeSlots(world), mid = at.x + CARD / 2;
  panel(c, 'slot_34', at);
  const x = at.x + WOOD, y = at.y + WOOD, side = CARD - WOOD * 2;
  combo.forEach((id, i) => {
    c.fillStyle = kitColor(id);
    if (i === 0) { c.fillRect(x, y, side, side); return; }
    // the second colour takes the right of the card, row by row so that its edge is as crisp as the art's
    for (let r = 0; r < side; r++) { const from = Math.round(mid + SLANT - 2 * SLANT * r / (side - 1)); c.fillRect(from, y + r, x + side - from, 1); }
  });
  if (shape) {
    // faint while he has not learned it (the runes' own shape can be one)
    c.globalAlpha = shapeKnown(world, shape) ? 1 : 0.35;
    iconCentred(c, `shape_${shape}`, mid, at.y + CARD / 2 - 2);
    c.globalAlpha = 1;
  }
  for (let k = 0; k < slots; k++) {
    const gx = mid + (k - (slots - 1) / 2) * GEM_GAP, gy = at.y + CARD - 2;
    const pip = elementPip(RUNES.find(r => r.id === combo[k])?.tag ?? null);
    iconCentred(c, pip ? 'gem_full' : 'gem_empty', gx, gy);
    if (pip) iconCentred(c, pip, gx, gy);
  }
}
