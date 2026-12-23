// The dev view of what the rules measure: where walking is blocked, what a spell must reach to land, where a
// spell or a monster's hit is about to land, and what the mage is aiming at. Looks only. The dev overlay (` key)
// and the asset lab's test ground draw it over the world; nothing in a prod build calls it.
import { hurtBox, vecOf, type Actor } from '../game/actors';
import { hitBox } from '../game/area';
import { attackOf, monsterRow } from '../game/data/monsters';
import { spellRow, type Shape } from '../game/data/spells';
import { lockTarget } from '../game/mage';
import { AIM_CONE, aimShot, SHOT_PAD } from '../game/spells';
import type { World } from '../game/world';
import { areaHere, stateHere } from '../game/here';

type Ctx = CanvasRenderingContext2D;

/** What each colour means, for whoever shows the boxes (the dev overlay's text, the lab's panel). */
export const DEV_BOX_LEGEND: ReadonlyArray<{ color: string; text: string }> = [
  { color: '#c8352f', text: 'solid: blocks walking' },
  { color: '#2f6fc0', text: 'exit' },
  { color: '#ffe37a', text: 'feet: walks and blocks' },
  { color: '#ff7a3c', text: 'hurt box: spells land here' },
  { color: '#ff5ad2', text: 'shot in flight' },
  { color: '#5ad8ff', text: 'spell area and aim' },
  { color: '#ff3030', text: 'monster hit, and the dot it must reach' },
  { color: '#ffffff', text: 'aim lock' },
];

const ring = (c: Ctx, x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); };
const seg = (c: Ctx, x0: number, y0: number, x1: number, y1: number): void => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
const outline = (c: Ctx, x: number, y: number, halfW: number, halfD: number): void => c.strokeRect(x - halfW + 0.5, y - halfD + 0.5, halfW * 2 - 1, halfD * 2 - 1);

/** Where a spell of this shape would land if the mage cast it now: a shot's way, the circle a spray or a ring covers, or the line a wall rises on. */
export function drawSpellArea(c: Ctx, world: World, shape: Shape): void {
  const m = world.mage;
  c.save();
  c.lineWidth = 1;
  c.strokeStyle = 'rgba(90, 216, 255, 0.95)';
  if (shape.kind === 'bolt') {
    const v = aimShot(world, m, shape.range);
    seg(c, m.x, m.y, m.x + v.x * shape.range, m.y + v.y * shape.range);
  } else if (shape.kind === 'spray' || shape.kind === 'wall') {
    const o = lockTarget(world), d = o ? Math.hypot(o.x - m.x, o.y - m.y) : 0;
    const v = o && d > 1e-6 ? { x: (o.x - m.x) / d, y: (o.y - m.y) / d } : vecOf(m.dir);
    const cx = m.x + v.x * shape.dist, cy = m.y + v.y * shape.dist;
    if (shape.kind === 'spray') ring(c, cx, cy, shape.radius);
    else seg(c, cx + v.y * shape.len / 2, cy - v.x * shape.len / 2, cx - v.y * shape.len / 2, cy + v.x * shape.len / 2);
  } else ring(c, m.x, m.y, shape.radius);
  c.restore();
}

/** Draw every box and reach for the mage's area, in map pixels (call inside the camera transform). */
export function drawDevBoxes(c: Ctx, world: World): void {
  const area = areaHere(world), m = world.mage, here = stateHere(world);
  const actors: Actor[] = [...here.actors, m];
  c.save();
  c.lineWidth = 1;
  c.fillStyle = 'rgba(200, 53, 47, 0.45)';
  for (const t of area.props) if (t.solid) c.fillRect(t.x - t.solid.halfW, t.y - t.solid.up, t.solid.halfW * 2, t.solid.up + t.solid.down);
  c.fillStyle = 'rgba(47, 111, 192, 0.45)';
  for (const e of area.exits) c.fillRect(e.x0, e.y0, e.x1 - e.x0, e.y1 - e.y0);
  c.fillStyle = 'rgba(255, 227, 122, 0.8)';
  for (const a of actors) c.fillRect(a.x - a.feet.halfW, a.y - a.feet.halfD, a.feet.halfW * 2, a.feet.halfD * 2);
  // hurt boxes, and the centre dot a monster's hit measures to
  c.strokeStyle = 'rgba(255, 122, 60, 0.95)';
  c.fillStyle = 'rgba(255, 48, 48, 1)';
  for (const a of actors) {
    const b = hurtBox(a);
    outline(c, a.x, a.y, b.halfW, b.halfD);
    c.fillRect(Math.round(a.x) - 1, Math.round(a.y) - 1, 2, 2);
  }
  // a prop's own hit box, where it is bigger than its solid ground (Wick's lantern)
  for (const t of area.props) { const b = t.hit && hitBox(t); if (b) c.strokeRect(t.x - b.halfW + 0.5, t.y - b.up + 0.5, b.halfW * 2 - 1, b.up + b.down - 1); }
  // shots in flight: a shot lands when this box meets a hurt box
  c.strokeStyle = 'rgba(255, 90, 210, 1)';
  for (const s of world.spells.shots) outline(c, s.x, s.y, SHOT_PAD, SHOT_PAD);
  if (m.state === 'cast' && m.casting) drawSpellArea(c, world, spellRow(m.casting).shape);
  else {
    // not casting: the cone a shot's aim assist looks in
    c.strokeStyle = 'rgba(90, 216, 255, 0.5)';
    const facing = vecOf(m.dir), a = Math.atan2(facing.y, facing.x);
    for (const side of [-1, 1]) seg(c, m.x, m.y, m.x + Math.cos(a + side * AIM_CONE) * 60, m.y + Math.sin(a + side * AIM_CONE) * 60);
  }
  // monster hits: a lunge's reach round the monster, a slam's ring ahead of it, a glob's splat where it will land
  c.strokeStyle = 'rgba(255, 48, 48, 0.95)';
  for (const a of here.actors) {
    if (a.kind !== 'monster' || (a.state !== 'windup' && a.state !== 'strike')) continue;
    const brain = world.monsters.brains[a.id], row = attackOf(monsterRow(a.row), brain?.move), aim = brain?.aim;
    if (row.behavior === 'chaser' || !aim) ring(c, a.x, a.y, row.radius);
    else ring(c, aim.x, aim.y, row.radius);
  }
  for (const p of world.monsters.spits) ring(c, p.tx, p.ty, attackOf(monsterRow(p.row), p.move).radius);
  // the aim lock
  const o = lockTarget(world);
  if (o) { c.strokeStyle = 'rgba(255, 255, 255, 0.9)'; seg(c, m.x, m.y, o.x, o.y); }
  c.restore();
}
