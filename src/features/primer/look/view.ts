// What the casting lessons show from frame to frame: over each of Old Fen's targets the picture of the shape it is for, a
// target shaking under the wrong one, and the story's gold marker over the button to press next (../rules/coach.ts). No words: the
// quest log has those.
import { sprite, type Ctx } from '../../../engine/gfx';
import { fingersDown, touchActive } from '../../../engine/input';
import { TARGET_SPRAY } from '../../../game/data/requestProps';
import { SHAPE_IDS, spellFor, type ShapeId } from '../../../game/data/spells';
import type { GameEvent } from '../../../game/events';
import type { World } from '../../../game/world';
import { ease, share } from '../../../scenes/easing';
import { fanBubble, shapeBubble } from '../../../scenes/hud';
import { hudPart } from '../../../scenes/hudParts';
import { hotbarSlot, runeSlot, shapeSlot, spellCardPlace } from '../../../scenes/layout';
import { markBob, type Mark } from '../../../scenes/requestView';
import { hintFor } from '../../../scenes/settings';
import { castHeld, FLICKS, mainButtonUse, touchButtons, type TouchButtonId } from '../../../scenes/touch';
import { icon, label, panel, type Rect } from '../../../scenes/ui';
import { must } from '../../../must';
import type { FeatureView } from '../../kinds';
import { nextPress, type Press } from '../rules/coach';
import { practiceOut } from '../rules/reading';
import { TARGET_LOOKS, TARGETS, TOWN } from '../rules/tables';

const MARKER = 'ui/story/marker.png';
/** The marker's size, and how far above a button its point stops. */
const MARK = 13, GAP = 2;
/** Steps the marker takes from the cast button to the shape it is flicked to, and waits there before it goes again. */
const SLIDE = 44, REST = 22;

export class PrimerView implements FeatureView {
  onEvents(_events: readonly GameEvent[]): void { /* the look plays those */ }
  step(): void { /* nothing is held */ }
  clear(): void { /* everything is read from the World */ }
  takeMemory(): null { return null; }

  marks(world: World): readonly Mark[] {
    if (world.mage.area !== TOWN || !practiceOut(world)) return [];
    const bob = markBob(world), out: Mark[] = [];
    TARGETS.forEach((t, i) => {
      // (one picture for the three dummies, over the middle one; it stays while they only lie there to spring up again)
      if ((world.primer.down[i] ?? 0) < 0 || (t.shape === 'spray' && t.id !== TARGET_SPRAY)) return;
      const up = (t.shape === 'bolt' ? TARGET_LOOKS.bolt : TARGET_LOOKS.spray).foot.y;
      // clear of the story's marker, which points at the first of them
      out.push({ x: t.x, y: t.y, draw: c => icon(c, `shape_${t.shape}`, t.x - 12, t.y - up - 42 + bob) });
    });
    return out;
  }

  hudText(c: Ctx, world: World): void {
    const press = nextPress(world);
    if (press) { hudPart('coach'); if (touchActive()) this.touch(c, world, press); else this.keys(c, world, press); }
  }

  /** The marker with its point just over the middle of a box's top edge. */
  private over(c: Ctx, world: World, box: Rect): void {
    const bob = Math.round(Math.sin(world.step / 11) * 2);
    sprite(c, MARKER, Math.round(box.x + box.w / 2) - 6, Math.round(box.y) - MARK - GAP + bob);
  }

  private keys(c: Ctx, world: World, press: Press): void {
    switch (press.on) {
      case 'staff': this.over(c, world, hotbarSlot(press.slot)); return;
      case 'rune': this.over(c, world, runeSlot(press.rune)); return;
      case 'shape': this.over(c, world, shapeSlot(SHAPE_IDS.indexOf(press.shape))); return;
      case 'cast': {
        // the spell is cast with a key and has no button of its own: the key stands over the card of the spell that is ready
        const card = spellCardPlace(), key = hintFor('cast'), w = Math.max(24, key.length * 7 + 12), cap = { x: Math.round(card.x + card.w / 2 - w / 2), y: card.y - 36, w, h: 14 };
        panel(c, 'keycap', cap);
        label(c, key, cap.x + w / 2, cap.y + 10, { size: 12, align: 'center' });
        this.over(c, world, cap);
      }
    }
  }

  private touch(c: Ctx, world: World, press: Press): void {
    const button = (id: TouchButtonId) => must(touchButtons().find(b => b.id === id), `the ${id} button`);
    const top = (id: TouchButtonId): Rect => { const b = button(id); return { x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }; };
    const rune = (i: number): TouchButtonId => (['rune0', 'rune1', 'rune2', 'rune3'] as const)[i] ?? 'rune0';
    if (press.on === 'staff') { this.over(c, world, hotbarSlot(press.slot)); return; }
    if (press.on === 'rune') { this.over(c, world, top(rune(press.rune))); return; }
    // the big button talks or picks something up just now: a rune pressed again makes it the cast button
    const loaded = world.spells.combo;
    if (mainButtonUse(world)) { this.over(c, world, top(rune(Math.max(0, ['fire', 'water', 'earth', 'wind'].indexOf(loaded[0] ?? 'fire'))))); return; }
    // a tap casts the runes in their own shape: any other is a flick of the button
    if (press.shape === null || spellFor(loaded)?.shape.kind === press.shape) { this.over(c, world, top('cast')); return; }
    if (press.on === 'shape' && !press.near) return;
    this.flick(c, world, press.shape);
  }

  /** The way to flick the cast button for a shape: its bubble where the fan will have it, and the marker going there from the button again and again. With the fan open, only the marker over the bubble. */
  private flick(c: Ctx, world: World, shape: ShapeId): void {
    const b = must(touchButtons().find(o => o.id === 'cast'), 'the cast button'), to = fanBubble(b, shape);
    if (fingersDown().some(f => castHeld(f.id))) { this.over(c, world, { x: to.x - to.r, y: to.y - to.r, w: to.r * 2, h: to.r * 2 }); return; }
    if (!FLICKS.some(f => f.shape === shape)) return;
    shapeBubble(c, shape, to.x, to.y, to.r);
    const k = ease(share(world.step % (SLIDE + REST), SLIDE));
    const x = b.x + (to.x - b.x) * k, y = b.y - 8 + (to.y - to.r - (b.y - 8)) * k;
    sprite(c, MARKER, Math.round(x) - 6, Math.round(y) - MARK);
  }
}
