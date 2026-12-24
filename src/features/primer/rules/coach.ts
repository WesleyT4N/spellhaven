// Which button comes next while a casting lesson is on: a plain reader of the World, so it is the same whichever way he plays.
// The view (../look/view.ts) points at the button on the screen. Nothing is locked: he can cast whatever he likes, and the
// pointing goes on from what is loaded then.
import { hitBox, type Prop } from '../../../game/area';
import { holdingStaff } from '../../../game/bag';
import { RUNES } from '../../../game/data/runes';
import { requestRow } from '../../../game/data/requests';
import { spellFor, type ShapeId } from '../../../game/data/spells';
import { LESSONS } from '../../../game/data/story';
import { fighting } from '../../../game/defense/state';
import { areaHere } from '../../../game/here';
import { questsLeft } from '../../../game/requests';
import { shapeKnown, shapeSet, spellPressed } from '../../../game/runes';
import { vecOf } from '../../../game/actors';
import { AIM_CONE } from '../../../game/spells';
import type { World } from '../../../game/world';
import { COACH_NEAR, TARGETS } from './tables';

const AIM_CONE_COS = Math.cos(AIM_CONE);

/** What to press next: the staff's slot on the hotbar, a rune (by its place in RUNES), a shape (`near`: cast in it now, the spell would reach), or cast (`shape`: the one it has to go off in, which on a touch screen is picked by the way the button is flicked). */
export type Press = { on: 'staff'; slot: number } | { on: 'rune'; rune: number } | { on: 'shape'; shape: ShapeId; near: boolean } | { on: 'cast'; shape: ShapeId | null };

/** What a lesson wants cast: at what, of which rune (any, for null) and in which shape (its own, for null). */
interface Wanted { prop: Prop | null; rune: string | null; shape: ShapeId | null }

/** The lesson he is at: of the jobs he has taken, the nearest thing before him that still wants a spell, or else the nearest at all. */
function lessonHere(world: World): Wanted | null {
  const m = world.mage, v = vecOf(m.dir);
  let best: Wanted | null = null, bestD = Infinity;
  for (const l of LESSONS) {
    const st = world.requests.byId[l.request], row = requestRow(l.request);
    if (st?.status !== 'open' || !st.taken || row?.area !== m.area) continue;
    for (const id of questsLeft(world, l.request)) {
      const prop = areaHere(world).props.find(p => p.id === id), dx = prop ? prop.x - m.x : 0, dy = prop ? prop.y - m.y : 0, d = Math.hypot(dx, dy);
      const far = d + (dx * v.x + dy * v.y >= d * AIM_CONE_COS ? 0 : COACH_NEAR);
      if (!prop || d > COACH_NEAR || far >= bestD) continue;
      const shape = TARGETS.find(t => t.id === id)?.shape ?? null;
      best = { prop, rune: shape ? null : elementOf(l.request), shape };
      bestD = far;
    }
  }
  return best;
}
/** The rune of the one element a request asks for. */
function elementOf(request: string): string | null {
  const goal = requestRow(request)?.goal, first = goal?.kind === 'all' ? goal.of[0] : goal;
  return first?.kind === 'tag' ? RUNES.find(r => r.tag === first.tag)?.id ?? null : null;
}

/** Would the runes loaded now reach this from where he stands, the way he faces: in this shape, or in the one they would go off in? */
export function reaches(world: World, p: Prop, shape: ShapeId | null = null): boolean {
  const spell = shape ? spellFor(world.spells.combo, shape) : spellPressed(world), m = world.mage, v = vecOf(m.dir), half = hitBox(p)?.halfW ?? 0;
  if (!spell) return false;
  const s = spell.shape, dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
  if (s.kind === 'ring') return d <= s.radius + half;
  if (s.kind === 'spray') return Math.hypot(dx - v.x * s.dist, dy - v.y * s.dist) <= s.radius + half;
  if (s.kind === 'bolt') return d <= s.range && d > 1 && (dx * v.x + dy * v.y) / d >= AIM_CONE_COS;
  return Math.abs(dx * v.x + dy * v.y - s.dist) <= 8 + half && Math.abs(dy * v.x - dx * v.y) <= s.len / 2;
}

/** The next press, or null while there is nothing to point out: no lesson near him, one he only has to walk up to or turn to, or a fight going on. */
export function nextPress(world: World): Press | null {
  const m = world.mage, fresh = world.primer.fresh, s = world.spells;
  if (!world.story.guided || m.hp <= 0 || world.tower.held || fighting(world)) return null;
  const want = lessonHere(world) ?? (fresh ? { prop: null, rune: null, shape: fresh.shape } : null);
  if (!want) return null;
  if (!holdingStaff(world)) { const slot = world.bag.bar.indexOf('staff'); return slot < 0 ? null : { on: 'staff', slot }; }
  if (want.rune ? !s.combo.includes(want.rune) : !s.combo.length) return { on: 'rune', rune: Math.max(0, RUNES.findIndex(r => r.id === want.rune)) };
  if (want.shape && shapeKnown(world, want.shape) && shapeSet(world) !== want.shape) return { on: 'shape', shape: want.shape, near: !want.prop || reaches(world, want.prop, want.shape) };
  return !want.prop || reaches(world, want.prop) ? { on: 'cast', shape: want.shape } : null;
}
