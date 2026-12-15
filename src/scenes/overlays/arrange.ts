// The room-arranging screen: opened by using a piece of furniture in the mage's room. The game waits while it is
// up, like under any overlay, but nothing covers the room: a marker shows the chosen piece, the piece picked up
// floats a little over the square of floor it would take (pale where it can stand, red where it cannot), and it
// is slid with the walk keys or dragged with a finger or the mouse. Setting it down asks the rules (the `move`
// act); the rules decide where a piece may stand (game/furniture.ts) and this screen only shows their answer.
import { H, sprite, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import type { Prop } from '../../game/area';
import { FACES, GRID, faced, faces, furniture, groundOf, placeRefusal, settle, type Face } from '../../game/furniture';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { hintFor } from '../settings';
import type { SoundName } from '../sound';
import { inRect, kitColor, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

/** The piece in hand: where it would stand, which way it faces, and whether the rules would have it there. */
export interface Carried { id: string; x: number; y: number; face: Face; ok: boolean; moved: boolean }

const MARKER = 'ui/arrange/marker.png';
/** How high a piece in hand floats over its spot, in pixels, and how many steps it takes to rise there. */
const LIFT = 5, RISE_STEPS = 8;
/** How far a finger must travel before a press on a piece is a drag and not a tap. */
const DRAG_SLOP = 4;

type Button = 'set' | 'turn' | 'back' | 'tidy' | 'done';
const BUTTON_NAME: Record<Button, string> = { set: 'Set down', turn: 'Turn', back: 'Cancel', tidy: 'Put all back', done: 'Done' };

export class ArrangeOverlay implements Overlay {
  /** The piece the marker is on. */
  selected: string;
  /** The piece picked up, or null. The play scene draws it where this says while it is in hand. */
  carried: Carried | null = null;
  private tick = 0;
  /** The step the piece in hand was picked up on, for its rise. */
  private liftedAt = 0;
  /** While a finger or the mouse holds the piece: from the pointer to the piece's base point, and where the press began. */
  private drag: { dx: number; dy: number; x0: number; y0: number; far: boolean } | null = null;

  /**
   * `ask` hands an act to the rules, `camera` is the play scene's, `play` plays a sound, and `first` is the piece
   * that was used to open the screen.
   */
  constructor(private world: World, private ask: (act: Act) => void, private camera: () => { x: number; y: number }, private play: (name: SoundName) => void, first?: string) {
    const all = furniture(world);
    this.selected = all.find(p => p.id === first)?.id ?? all[0]?.id ?? '';
  }

  /** How far the piece in hand has risen, 0 to LIFT. */
  lift(): number { return this.carried ? Math.round(LIFT * Math.min(1, (this.tick - this.liftedAt) / RISE_STEPS)) : 0; }

  private piece(id = this.selected): Prop | undefined { return furniture(this.world).find(p => p.id === id); }

  /** The buttons along the bottom, for what is going on. */
  private buttons(): Array<{ id: Button; rect: Rect }> {
    const p = this.piece(this.carried?.id);
    const ids: Button[] = this.carried ? ['set', ...(p && faces(p).length > 1 ? ['turn' as const] : []), 'back'] : ['tidy', 'done'];
    const w = 84, gap = 8, total = ids.length * w + (ids.length - 1) * gap, x0 = Math.round(view.w / 2 - total / 2);
    return ids.map((id, i) => ({ id, rect: { x: x0 + i * (w + gap), y: H - 34, w, h: 26 } }));
  }

  private pickUp(id: string): void {
    const p = this.piece(id);
    if (!p) return;
    this.selected = id;
    const now = this.world.tower.layout[id];
    this.carried = { id, x: p.x, y: p.y, face: now?.face ?? 's', ok: true, moved: false };
    this.liftedAt = this.tick;
    this.play('furniture-lift');
  }

  /** Try the piece in hand at a spot (brought onto the grid) and facing. */
  private carryTo(x: number, y: number, face: Face): void {
    const c = this.carried!;
    const spot = settle(this.world, c.id, x, y, face);
    if (spot.x === c.x && spot.y === c.y && face === c.face && c.moved) return;
    Object.assign(c, { x: spot.x, y: spot.y, face, moved: true, ok: placeRefusal(this.world, c.id, spot) === null });
  }

  /** Set the piece in hand down where it is, if the rules allow it there. False if they do not. */
  private setDown(): boolean {
    const c = this.carried!;
    if (!c.moved) { this.carried = null; this.play('furniture-set'); return true; }
    if (!c.ok) { this.play('refuse'); return false; }
    this.ask({ kind: 'move', prop: c.id, x: c.x, y: c.y, face: c.face });
    this.carried = null; // the World takes the step before the next frame: the piece is drawn at its new spot from then on
    return true;
  }

  private turn(): void {
    const c = this.carried!, p = this.piece(c.id);
    const can = p ? faces(p) : [];
    if (can.length < 2) return;
    const order = FACES.filter(f => can.includes(f));
    this.carryTo(c.x, c.y, order[(order.indexOf(c.face) + 1) % order.length]);
    this.play('furniture-turn');
  }

  /** The piece under a point of the screen: the one drawn last there, so what is seen on top is what is taken. */
  private pieceAt(at: { x: number; y: number }): Prop | undefined {
    const cam = this.camera(), x = at.x + cam.x, y = at.y + cam.y;
    const over = furniture(this.world).filter(p => x >= p.x - p.foot.x && x < p.x - p.foot.x + p.w && y >= p.y - p.foot.y && y < p.y - p.foot.y + p.h);
    return over.sort((a, b) => b.y - a.y)[0];
  }

  /** The next piece from the chosen one in a direction: the nearest one that way, pieces straight ahead first. */
  private step(dx: number, dy: number): void {
    const from = this.piece();
    if (!from) return;
    let best: Prop | undefined, bestScore = Infinity;
    for (const p of furniture(this.world)) {
      if (p.id === from.id) continue;
      const along = (p.x - from.x) * dx + (p.y - from.y) * dy, across = Math.abs((p.x - from.x) * dy) + Math.abs((p.y - from.y) * dx);
      if (along <= 0) continue;
      const score = along + across * 2;
      if (score < bestScore) { best = p; bestScore = score; }
    }
    if (best) this.selected = best.id;
  }

  update(ui: UiInput): 'close' | void {
    this.tick++;
    const dx = (ui.right ? 1 : 0) - (ui.left ? 1 : 0), dy = (ui.down ? 1 : 0) - (ui.up ? 1 : 0);
    if (ui.tap) {
      const button = this.buttons().find(b => inRect(ui.tap!, b.rect))?.id;
      if (button === 'done') return 'close';
      if (button === 'tidy') { this.ask({ kind: 'tidy' }); return; }
      if (button === 'set') { this.setDown(); return; }
      if (button === 'turn') { this.turn(); return; }
      if (button === 'back') { this.carried = null; this.drag = null; this.play('furniture-set'); return; }
      // a press on a piece takes hold of it: it follows the finger until it is let go
      const hit = this.pieceAt(ui.tap);
      if (hit && (!this.carried || hit.id === this.carried.id)) {
        if (!this.carried) this.pickUp(hit.id);
        const c = this.carried!, cam = this.camera();
        this.drag = { dx: c.x - cam.x - ui.tap.x, dy: c.y - cam.y - ui.tap.y, x0: ui.tap.x, y0: ui.tap.y, far: false };
      }
    }
    const c = this.carried;
    if (this.drag && c) {
      const d = this.drag, at = ui.drop ?? ui.point;
      if (at) {
        if (Math.hypot(at.x - d.x0, at.y - d.y0) > DRAG_SLOP) d.far = true;
        const cam = this.camera();
        if (d.far) this.carryTo(at.x + d.dx + cam.x, at.y + d.dy + cam.y, c.face);
      }
      if (ui.drop || !ui.point) {
        // let go after a drag: it is set down there, or goes back if it cannot stand there. A tap leaves it in hand
        if (d.far && !this.setDown()) this.carried = null;
        this.drag = null;
      }
      return;
    }
    if (!c) {
      if (ui.cancel) return 'close';
      if (dx || dy) this.step(dx, dy);
      else if (ui.confirm && !ui.tap && this.selected) this.pickUp(this.selected);
      return;
    }
    if (ui.cancel) { this.carried = null; this.play('furniture-set'); return; }
    if (dx || dy) this.carryTo(c.x + dx * GRID, c.y + dy * GRID, c.face);
    else if (ui.tab) this.turn();
    else if (ui.confirm && !ui.tap) this.setDown();
  }

  draw(c: Ctx): void {
    const cam = this.camera(), held = this.carried;
    const p = this.piece(held?.id ?? this.selected);
    if (p) {
      // the square of floor the piece takes, or would take
      const at = held ? faced({ ...p, x: held.x, y: held.y }, held.face) : p, g = groundOf(at);
      const x = at.x - g.halfW - cam.x, y = at.y - g.up - cam.y, w = g.halfW * 2, h = g.up + g.down;
      c.fillStyle = !held || held.ok ? kitColor('cream', '#fff6e6') : kitColor('hp', '#c8352f');
      if (held) { c.globalAlpha = 0.22; c.fillRect(x, y, w, h); }
      c.globalAlpha = 0.85;
      c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
      c.globalAlpha = 1;
      // the marker over the chosen piece, bobbing slowly; a piece in hand needs none
      if (!held) sprite(c, MARKER, Math.round(at.x - cam.x) - 7, Math.round(at.y - at.foot.y - cam.y) - 18 + Math.round(Math.sin(this.tick / 14) * 2));
    }
    for (const b of this.buttons()) panel(c, b.id === 'set' || b.id === 'done' ? 'button_primary' : 'button_secondary', b.rect);
  }

  drawText(c: Ctx): void {
    for (const b of this.buttons()) label(c, BUTTON_NAME[b.id], b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2 + 5, { align: 'center', color: b.id === 'set' || b.id === 'done' ? 'cream' : 'text' });
    const held = this.carried, p = this.piece(held?.id);
    const keys = held
      ? `${hintFor('up')}${hintFor('left')}${hintFor('down')}${hintFor('right')}: move   ${hintFor('interact')}: set down${p && faces(p).length > 1 ? `   ${hintFor('craft')}: turn` : ''}   Esc: cancel`
      : `${hintFor('up')}${hintFor('left')}${hintFor('down')}${hintFor('right')}: choose   ${hintFor('interact')}: pick up   Esc: done`;
    label(c, touchActive() ? (held ? 'Drag it to a new spot' : 'Drag a piece to move it') : keys, view.w / 2, H - 42, { align: 'center', outline: true });
  }
}
