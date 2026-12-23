// What supper in the square shows from frame to frame: the light of the lanterns and the candles, a note over whoever wants to ask him to the
// first one and over the empty place at the table once they wait for him, the rune each dark lantern asks for, and the scene of the supper itself:
// the camera goes along the table to whoever is speaking. The first one is the end of the story, and the last page follows it (ending.ts).
import type { GameEvent } from '../../../game/events';
import { villagerRow } from '../../../game/data/villagers';
import type { World } from '../../../game/world';
import { drawBody } from '../../../scenes/characterView';
import type { HdView } from '../../../scenes/hdView';
import { cell } from '../../../engine/gfx';
import type { Film, MemoryScene, Speaker } from '../../../scenes/overlays/cutscene';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import type { Shot } from '../../../scenes/shots';
import { icon } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';
import type { TableLine } from '../rules/events';
import { allOut, guest, hostOf, seatOf, SQUARE } from '../rules/reading';
import { BELL_AT, LAMPS, MAGE_SEAT, SEATS, TABLE, type Element } from '../rules/tables';
import { EndingOverlay } from './ending';

const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
const BURN = { fire: 'stone-burn-fire', water: 'stone-burn-water', earth: 'stone-burn-earth', wind: 'stone-burn-wind' } as const;
const GLOW: Record<Element, readonly [number, number, number]> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };
/** How near he must be to a dark lantern for its rune to show, in pixels, and where the two candles stand along the table. */
const NEAR = 260, CANDLES = [-58, 54];

/** Somebody at the table, as the talk box shows them. */
export function speakerOf(id: string): Speaker {
  const row = villagerRow(id);
  return { actor: id, name: row?.name ?? id, speaker: id, face: (c, x, y) => { if (row) cell(c, `${row.sprite}/idle.png`, 0, 0, 48, 48, x, y); } };
}

/** The whole table from a little way off, or close on whoever is speaking: from one side of them and then the other. */
const WIDE: Shot = { x: TABLE.x, y: TABLE.y - 26, zoom: 1.25, pitch: 32, turn: -5 }, LAST: Shot = { x: TABLE.x, y: TABLE.y - 40, zoom: 0.95, pitch: 40, turn: 4 };
/** The last page's: the table in the middle, between the game's name and the page. */
const END: Shot = { ...LAST, y: TABLE.y - 112, zoom: 1.1 };
const shotOf = (l: TableLine, i: number, n: number): Shot => {
  if (l.by === null) return i === n - 1 ? LAST : WIDE;
  const seat = seatOf(SEATS[l.by] ?? 0);
  // (leaning back to the middle, so those beside them are in it too)
  return { x: seat.x + (TABLE.x - seat.x) * 0.25, y: seat.y - 12, zoom: 1.75, pitch: 28, turn: i % 2 ? 5 : -5 };
};
export const filmOf = (lines: readonly TableLine[]): Film =>
  ({ lines: lines.map(l => ({ text: l.text, by: l.by === null ? null : speakerOf(l.by) })), shots: lines.map((l, i) => shotOf(l, i, lines.length)) });

export class SupperView implements FeatureView {
  private asks: MemoryScene | null = null;
  private film: Film | null = null;

  clear(): void { /* a scene that is asked for opens on the same step */ }
  takeMemory(): MemoryScene | null { const m = this.asks; this.asks = null; return m; }
  takeFilm(): Film | null { const f = this.film; this.film = null; return f; }

  onEvents(events: readonly GameEvent[], _parts: ParticleFx, world: World): void {
    for (const e of events) {
      if (e.type === 'supper-asked') {
        const a = guest(world, e.villager);
        this.asks = { ...speakerOf(e.villager), x: e.x, y: e.y, lines: e.lines, draw: c => { if (a) drawBody(c, a); } };
      } else if (e.type === 'supper-began') {
        this.film = { ...filmOf(e.lines), ...(e.first ? { after: (host, over) => new EndingOverlay(host, world, END, over) } : {}) };
      }
    }
  }

  step(world: World, parts: ParticleFx): void {
    if (world.mage.area !== SQUARE || !allOut(world)) return;
    LAMPS.forEach((l, i) => { if (world.supper.lit[i]) parts.hold(`supper:${i}`, BURN[l.element], l.x, l.y + 1); });
  }

  marks(world: World): readonly Mark[] {
    const m = world.mage, s = world.supper, bob = Math.round(Math.sin(world.step / 14) * 1.5), out: Mark[] = [];
    if (m.area !== SQUARE || !s.first) return out;
    const host = hostOf(world), a = !s.asked && !s.been && world.time.minutes < BELL_AT && host !== undefined ? guest(world, host) : undefined;
    if (a) out.push({ x: a.x, y: a.y, draw: c => icon(c, 'marker_request', Math.round(a.x) - 9, Math.round(a.y) - 66 + bob) });
    if (s.phase === 'on') { const at = seatOf(MAGE_SEAT); out.push({ ...at, draw: c => icon(c, 'marker_request', at.x - 9, at.y - 42 + bob) }); }
    if (allOut(world) && (s.phase === 'laid' || s.phase === 'on')) LAMPS.forEach((l, i) => {
      if (!s.lit[i] && Math.hypot(l.x - m.x, l.y - m.y) <= NEAR) out.push({ x: l.x, y: l.y, draw: c => icon(c, RUNE[l.element], l.x - 10, l.y - 82 + bob) });
    });
    return out;
  }

  lights(v: HdView, world: World): void {
    const s = world.supper;
    if (world.mage.area !== SQUARE || !s.pieces) return;
    // (they are lit for the evening, and burn down with the night)
    if (s.phase !== 'laid') CANDLES.forEach((dx, i) => { const k = 0.9 + 0.1 * Math.sin(world.step * 0.23 + i * 2); v.light(TABLE.x + dx, TABLE.y - 10, 40, 120, 1.05 * k, 0.7 * k, 0.34 * k); });
    LAMPS.forEach((l, i) => {
      if (!s.lit[i] || s.pieces < i + 2) return;
      const [r, g, b] = GLOW[l.element], k = 0.93 + 0.07 * Math.sin(world.step * 0.2 + i);
      v.light(l.x, l.y + 8, 46, 130, r * k, g * k, b * k);
      v.halo(l.x, l.y + 1, 54, 22, 0.5 * r * k, 0.5 * g * k, 0.5 * b * k);
    });
  }
}
