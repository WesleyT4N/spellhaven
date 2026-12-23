// How the shield over the inn looks (game/defense/, charged at the tower's rune stones by features/raising/): a great
// dome of toon particles over the inn while it stands, dimmer and with fewer hoops as it wears down, a ripple where a
// blow lands on its skin, and its opening, breaking and going out. And the HUD's part of it: its bar in the night's
// panel, and how many of the four stones are charged. Reads the World and draws; the view remembers only looks.
import { assetImage } from '../engine/assets';
import type { Ctx } from '../engine/gfx';
import { INN_SHIELD, innShield, nightAhead, nightOn, shieldHealth, TOWN } from '../game/defense';
import type { GameEvent } from '../game/events';
import type { World } from '../game/world';
import type { ParticleFx } from './particleFx';
import { hudPart } from './hudParts';
import { iconCentred, kitColor, kitSprite, panel, type Rect } from './ui';

type Worn = 0 | 1 | 2;
const DOME = ['inn-dome-0', 'inn-dome-1', 'inn-dome-2'] as const, FALL = ['inn-dome-fall-0', 'inn-dome-fall-1', 'inn-dome-fall-2'] as const;

export class ShieldView {
  /** How worn the dome that stood last step was, or null if none did. */
  private stood: Worn | null = null;

  onEvents(events: readonly GameEvent[], parts: ParticleFx): void {
    for (const e of events) {
      if (e.type === 'shield-raised') parts.burst('inn-dome-rise', e.x, e.y);
      else if (e.type === 'shield-broken') { parts.burst('inn-dome-break', e.x, e.y); this.stood = null; }
      else if (e.type === 'hit' && e.actor === INN_SHIELD.id) parts.burst('inn-dome-hit', e.x, e.y);
    }
  }

  /** Once a step: hold the dome, and let one that stood last step and is let down at dawn go out. */
  step(world: World, parts: ParticleFx): void {
    const dome = world.mage.area === TOWN ? innShield(world) : null;
    if (!dome) {
      if (this.stood !== null && world.mage.area === TOWN) parts.burst(FALL[this.stood], INN_SHIELD.x, INN_SHIELD.y);
      this.stood = null;
      return;
    }
    const left = dome.hp / (shieldHealth(world)?.max ?? dome.maxHp), worn = left > 0.66 ? 0 : left > 0.33 ? 1 : 2;
    this.stood = worn;
    parts.hold(`inn-dome:${worn}`, DOME[worn], dome.x, dome.y);
  }
}

/** The box of a strip of a bar's height, filled from the left. */
export function drawBarFill(c: Ctx, fill: string, x: number, y: number, w: number, share: number): void {
  const img = assetImage(kitSprite(fill)), full = Math.round(w * Math.max(0, Math.min(1, share)));
  if (img && full > 0) c.drawImage(img, 0, 0, 4, 6, x, y, full, 6);
}

/**
 * The tab that says how many of the four stones are charged for the next raid, with its middle at `mid` and its top at
 * `y`; null while it is not shown. It shows once the spire is lit, on the day of a raid and by the stones themselves.
 */
export function chargeTab(world: World, mid: number, y: number): Rect | null {
  const f = world.floors, w = 26 + f.charge.length * 9;
  return !f.light || world.defense.over || nightOn(world) || !(nightAhead(world) || world.mage.area === 'hill') ? null : { x: Math.round(mid - w / 2), y, w, h: 22 };
}
/** That tab: the shield's sign and a mark for each stone. */
export function drawCharge(c: Ctx, world: World, tab: Rect | null): void {
  if (!tab) return;
  const { x, y, w } = tab, f = world.floors;
  hudPart('shield charge');
  panel(c, 'panel_parchment_flat', { x, y, w, h: 22 });
  iconCentred(c, 'mark_resist', x + 12, y + 11);
  f.charge.forEach((on, i) => {
    const px = x + 21 + i * 9;
    c.fillStyle = kitColor('ink');
    c.fillRect(px, y + 7, 7, 8);
    c.fillStyle = on ? '#5ab6e8' : '#8a7690';
    c.fillRect(px + 1, y + 8, 5, 6);
    if (on) { c.fillStyle = '#bfe8ff'; c.fillRect(px + 1, y + 8, 5, 2); }
  });
}
