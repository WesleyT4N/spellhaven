// The area the mage is in and everything in it, put on the HD stage (hdView.ts) once a frame: the ground as a plane,
// everything standing on it as a model or an upright card, the effects on sheets and as toon particles, with lights for
// the lamps, fires, windows and spells. It reads the World, and what plays in it (worldLooks.ts), and changes neither.
// The play scene (play.ts) owns one and says where the camera stands; a cutscene's shot moves it from there
// (playCamera.ts). How a prop stands, and the light it gives, is propStage.ts's.
import { H, sprite, view, type Ctx } from '../engine/gfx';
import { DEV_TOOLS } from '../flags';
import { isDark } from '../features/looks';
import { isPillar, type Actor } from '../game/actors';
import { areaH, areaW, type Area, type Prop } from '../game/area';
import { onStairs, type OnStairs } from '../game/crossing';
import { dousable } from '../game/data/monsters';
import type { Shape } from '../game/data/spells';
import { isDefenseActor, type Placed } from '../game/defense';
import { floating } from '../game/furniture';
import { heightAt } from '../game/height';
import { areaHere, stateHere } from '../game/here';
import { stateOf } from '../game/states';
import type { World } from '../game/world';
import { drawBody, drawMage, drawStandee } from './characterView';
import { skyColour } from './day';
import { drawDefensesGround, drawPlaceGhost, wardHd, wardsStanding } from './defenseView';
import { drawDevBoxes, drawSpellArea } from './devBoxes';
import { drawDropsHd } from './dropView';
import { drawFloatFloor, floatLift } from './furnitureView';
import { cropProps, drawPlots } from './gardenView';
import { GroundCache } from './groundView';
import { hdFor, HdView, nightOf } from './hdView';
import { LandGround, LandView } from './landView';
import { drawLock, drawMonster, drawMonsterBody, drawRemains, drawWarnings } from './monsterView';
import type { Cut } from './overlays/cutscene';
import { filmed, playView } from './playCamera';
import { cutTree, propLights, propShape, propSprite } from './propStage';
import { drawRaidWays } from './raidWaysView';
import { drawObstacle, drawObstacleBody, MARK_FRONT, MARK_HALF, requestMarks } from './requestView';
import { isIndoors } from './shadows';
import { inGround } from './shapes';
import type { Spot } from './shots';
import { storyMarks } from './storyView';
import { drawOnProp } from './towerView';
import type { Rect } from './ui';
import { drawFx } from './worldFx';
import type { WorldLooks } from './worldLooks';

/** The hour the mine is lit as (past midnight: the dark of night), and how high above his feet the staff's glow hangs there. */
const CAVE_CLOCK = 1440 + 90, STAFF_GLOW_H = 30;

/** What a frame shows besides the World as it is. */
export interface Showing {
  /** A cutscene's view and the stand-ins it shows, while one runs. */
  cut: Cut | null;
  /** Steps spent in cutscenes so far: the World stands still in one, but the wind and the water go on, and never jump back. */
  cutSteps: number;
  /** The title screen's view: not of the mage, but sharp around this spot. */
  look?: Spot;
  /** Dev tools: the boxes things are hit and blocked by, and where a spell of this shape would land. */
  boxes?: boolean;
  shape?: Shape | null;
}

/** One frame: what is shown, and what is worked out once for all of it. */
interface Frame extends Showing {
  world: World;
  area: Area;
  /** The part of the map the sheets cover. */
  r: Rect;
  /** How dark it is, 0 to 1. */
  night: number;
  /** Where he is on an exit's stairs. */
  climb: OnStairs | null;
}

/** The box a thing standing at `t` is drawn in. */
const boxOf = (t: Spot, w = 128, h = 136): Rect => ({ x: Math.round(t.x) - w / 2, y: Math.round(t.y) - h + 24, w, h });

export class WorldStage {
  /** The stage's sheets and atlases for this world. The dev hook asks it where things are on the screen. */
  readonly view = new HdView();
  /** The ground of the area he is in, drawn once and kept, what has been burned, dug and watered of it, and the tall grass with the fires in it. */
  private ground = new GroundCache();
  private landGround = new LandGround();
  private land = new LandView();
  /** The area whose sprites have all been put on the stage's atlas. */
  private warmFor: Area | null = null;
  /** This frame's props that stand still, the sprite each shows, and the ink id each one's model got when the still scenery was recorded (all in the same order). */
  private stills: Prop[] = []; private stillPaths: string[] = []; private stillIds: number[] = [];

  constructor(private looks: WorldLooks) {}

  /** Another World is shown in this one's place: its sprites are put on the atlas afresh. */
  clear(): void { this.warmFor = null; }

  /**
   * Show the World on the stage, lit for its hour, seen from `flat` (the top-left corner of the screen in map pixels).
   * The flat layer `c` is left clear where the stage shows through. Returns false if nothing was shown: there is no
   * stage, or no picture of the ground.
   */
  draw(c: Ctx, world: World, flat: Spot, showing: Showing): boolean {
    if (!hdFor(c)) return false;
    const { looks, view: v } = this, area = areaHere(world), ground = this.ground.of(area), { look, cutSteps } = showing;
    if (!ground) return false;
    const kick = looks.feel.offset(), indoors = isIndoors(world.mage.area), climb = onStairs(world), cut = look ? null : showing.cut;
    const rest = look ? { ...flat, zoom: 1 } : playView(world, flat, climb), film = cut ? filmed(world, cut, rest) : null, near = film ?? rest, zoom = near.zoom;
    // the mine is lit as the dead of night whatever the hour, by the glow of his staff and the crystals in its walls
    const cave = isDark(world.mage.area), minutes = cave ? CAVE_CLOCK : world.time.minutes;
    const cam = { x: near.x - kick.x, y: near.y - kick.y }, air = world.step + cutSteps;
    const at = look ?? world.mage, k = cut?.away ?? 0, focus = cut ? { x: at.x + (cut.shot.x - at.x) * k, y: at.y + (cut.shot.y - at.y) * k } : { x: at.x, y: at.y };
    v.begin(area, cam, ground, minutes, air, focus, indoors, zoom, film?.lens);
    const f: Frame = { ...showing, cut, world, area, r: v.covered, night: indoors ? 0.6 : nightOf(minutes), climb };
    this.drawFloor(f, air);
    this.drawStanding(f);
    this.drawGhost(f);
    drawDropsHd(v, world);
    for (const x of looks.views) { x.lights?.(v, world); x.stage?.(v, world); }
    if (cave) {
      const glow = 1 + 0.04 * Math.sin(world.step * 0.21);
      v.light(world.mage.x, world.mage.y + 6, STAFF_GLOW_H, 190, 1.25 * glow, 1.0 * glow, 0.7 * glow);
    }
    if (!cut) this.drawMarks(world); // (a cutscene has none: they are the player's)
    v.front(g => {
      drawFx(g, looks.fx, 'front');
      if (DEV_TOOLS && f.boxes) drawDevBoxes(g, world);
      if (DEV_TOOLS && f.shape) drawSpellArea(g, world, f.shape);
    });
    // the toon particles, among everything else, with the light they give
    looks.particles.draw(v);
    this.land.draw(v, world);
    looks.weather.draw(v, world);
    v.air = looks.weather.air;
    v.end(minutes, cam);
    c.clearRect(0, 0, view.w, H);
    looks.weather.veil(c, { x: (focus.x - cam.x) * zoom, y: (focus.y - 14 - heightAt(area, focus.x, focus.y) - cam.y) * zoom }, skyColour(minutes));
    return true;
  }

  /** What lies on the ground, on the sheet the light and the shadows fall on, and what shines on it. */
  private drawFloor({ world, area, r, cut, look }: Frame, air: number): void {
    const v = this.view, { looks } = this;
    v.lit(g => {
      this.ground.waves(g, area, r, r.w, r.h, air);
      this.landGround.draw(g, world, r);
      drawPlots(g, world, world.mage.area, groundProps(world));
      drawDefensesGround(g, world);
      drawRemains(g, looks.remains);
      drawFloatFloor(g, world); // the room's grid and the square a floating piece of furniture would take
    });
    v.shining(g => { if (!cut && !look) drawRaidWays(g, world, r); drawPlaceGhost(g, world); if (!cut?.vision) drawWarnings(g, world); drawLock(g, world); drawFx(g, looks.fx, 'behind'); });
  }

  /** Everything that stands on the ground: the props, then whoever is here. */
  private drawStanding(f: Frame): void {
    const { world, area, r, cut } = f, held = world.tower.held?.prop, lift = floatLift(world);
    const warm = this.warmFor === area; this.warmFor = area;
    const ghost = cut?.ghost, actors = ghost?.actor ? stateHere(world).actors.filter(a => a.id !== ghost.actor) : stateHere(world).actors;
    const things: Array<Prop | Actor | Placed> = [...this.drawStills(f, held), ...actors, world.mage, ...wardsStanding(world), ...(cut?.extras ?? [])];
    for (const t of things) {
      // only what the sheets cover can be seen. On the first frame in an area everything is drawn, so every sprite is on the
      // atlas before he walks: a sprite first met mid-dash would be prepared and sent then, and the frame would be late
      if (warm && (t.x < r.x - 160 || t.x > r.x + r.w + 160 || t.y < r.y - 40 || t.y > r.y + r.h + 380)) continue;
      if ('ward' in t) wardHd(this.view, world, t);
      else if ('sprite' in t) this.drawProp(f, t, t.id === held ? lift : 0);
      else if (t === world.mage) this.drawMage(f);
      else this.drawActor(f, t);
    }
  }

  /**
   * The props that stand still are the still scenery: sent to the graphics card once, and again only when one of them
   * changes. Gives back the others, to be drawn each frame.
   */
  private drawStills({ world, night }: Frame, held: string | undefined): Prop[] {
    const { view: v, stills, stillPaths, stillIds } = this, moving: Prop[] = [];
    stills.length = 0; stillPaths.length = 0;
    const sort = (p: Prop): void => {
      const path = propSprite(world, p);
      if (inGround(path)) return; // painted with the ground
      if (p.id === held || this.busy(world, p)) { moving.push(p); return; }
      v.still(p.id, path, p.x, p.y, p.course);
      stills.push(p); stillPaths.push(path);
    };
    propsHere(world).forEach(sort);
    cropProps(world, world.mage.area).forEach(sort);
    if (v.stale) v.scenery(() => { stillIds.length = 0; stills.forEach((p, i) => { stillIds.push(propShape(v, p, stillPaths[i] ?? '')); }); });
    stills.forEach((p, i) => { propLights(v, world, p, stillPaths[i] ?? '', night, stillIds[i] ?? 0); });
    return moving;
  }

  /** Is this prop on the move: a tree being cut, or one a feature's view is playing something on? */
  private busy(world: World, p: Prop): boolean {
    for (const x of this.looks.views) if (x.busy?.(p)) return true;
    return this.looks.timber.busy(world, world.mage.area, p);
  }

  /**
   * One prop that is not still scenery, in the shape shapes.json gives its sprite: a model, a box fitted to it, an
   * upright card, or lying flat. With the light it gives if it is a lamp, a fire or a house at night. `up` holds it off the ground.
   */
  private drawProp({ world, night }: Frame, p: Prop, up: number): void {
    const { view: v, looks } = this, path = propSprite(world, p), pose = looks.timber.pose(world, world.mage.area, p);
    if (pose) {
      // with no model of it there is only its picture
      if (!cutTree(v, path, p, pose)) v.drawn({ x: Math.round(p.x) - 128, y: Math.round(p.y) - 168, w: 256, h: 192 }, p.y, g => looks.feel.actor(g, p, q => this.paintProp(q, world, p)), { shadow: true });
    }
    else if (looks.views.some(x => x.busy?.(p) && x.draw?.(v, p, path))) return;
    else propLights(v, world, p, path, night, propShape(v, p, path, up));
  }

  private drawMage({ world, cut, climb }: Frame): void {
    if (cut?.vision) return;
    // on an exit's stairs he is drawn where they have taken him, walking, though his place in the World is still their foot
    // (his feet always land on a whole pixel, as the camera does, or he would tremble against the moving room)
    const { looks } = this, row = Math.round(climb?.y ?? 0);
    const m = climb ? { ...world.mage, x: climb.x, y: row, dir: climb.dir, t: climb.t, state: climb.walking ? 'walk' as const : 'idle' as const } : world.mage, seen = climb ? { ...world, mage: m } : world;
    this.view.drawn(boxOf(m), m.y, g => looks.feel.actor(g, m, q => drawMage(q, seen, looks)), { shadow: g => drawMage(g, seen, looks), ...(climb ? { lift: row - Math.round(climb.y - climb.h) } : { blob: m.feet.halfW }) });
  }

  /** Anybody but the mage: a monster, a barrier, an obstacle, a villager or a dummy. */
  private drawActor({ world, cut, cutSteps }: Frame, a: Actor): void {
    const { view: v, looks: { feel, barriers } } = this;
    if (a.kind === 'monster') {
      const body = (g: Ctx): void => drawMonsterBody(g, world, a, Math.round(a.x), Math.round(a.y));
      // (one that is only in a cutscene has no signs over its head)
      v.drawn(boxOf(a), a.y, cut?.vision || cut?.extras.includes(a) ? body : g => drawMonster(g, world, a, feel), { shadow: body, blob: a.feet.halfW });
      // its lantern's light, out while a soaking has it doused
      if (a.row === 'lantern-shade' && !(dousable(a.row) && stateOf(world, a.id) === 'wet')) v.light(a.x, a.y, 22, 90, 0.75, 0.5, 1.1);
    }
    else if (isDefenseActor(a)) barriers.draw(v, a, feel);
    else if (isPillar(a)) return; // a wall spell's pillar is all toon particles (particleFx.ts, `pillars`)
    else if (a.kind === 'obstacle') v.drawn(boxOf(a, 192), a.y, g => feel.actor(g, a, q => drawObstacle(q, a)), { shadow: g => drawObstacleBody(g, a) });
    else {
      // (nobody talks with their mouth full)
      const who = cut?.speaking === a.id ? { ...a, state: 'idle' } : a;
      v.drawn(boxOf(a), a.y, g => feel.actor(g, a, q => drawStandee(q, who, cutSteps)), { shadow: g => drawBody(g, who, cutSteps), blob: a.feet.halfW });
    }
  }

  /**
   * Someone who is only a memory, in a scene of their own (the last mage at one of her old spells): so she throws no
   * shadow and lights the ground a little. One who is really there is drawn as anybody is, only talking.
   */
  private drawGhost({ cut }: Frame): void {
    const v = this.view, ghost = cut?.ghost;
    if (ghost?.actor) v.drawn(boxOf(ghost), ghost.y, g => ghost.draw(g, ghost), { shadow: true });
    else if (ghost && ghost.shown > 0) {
      v.drawn(boxOf(ghost), ghost.y + 2, g => ghost.draw(g, ghost), { glow: 0.85 });
      v.light(ghost.x, ghost.y + 10, 22, 80, 0.35 * ghost.shown, 0.6 * ghost.shown, 0.95 * ghost.shown);
    }
  }

  /** The marks over heads and over the board stand up as cards just in front of what they mark, shining by themselves. */
  private drawMarks(world: World): void {
    for (const m of [...requestMarks(world), ...storyMarks(world), ...this.looks.views.flatMap(x => x.marks(world))]) {
      const half = Math.max(MARK_HALF, m.half ?? 0);
      this.view.drawn({ x: m.x - half, y: m.y - 232, w: half * 2, h: 240 }, m.y + MARK_FRONT, m.draw, { glow: 1 });
    }
  }

  /** Dev tools: the whole of the area the mage is in, ground and props, painted flat onto a canvas the size of the area. */
  drawMap(c: Ctx, world: World): void {
    const area = areaHere(world), corner = { x: 0, y: 0 }, w = areaW(area), h = areaH(area);
    this.ground.draw(c, area, corner, w, h);
    this.ground.waves(c, area, corner, w, h, world.step);
    drawPlots(c, world, area.id, groundProps(world));
    for (const p of [...area.props, ...cropProps(world, area.id)].sort((a, b) => a.y - b.y)) {
      if (inGround(propSprite(world, p))) continue;
      this.paintProp(c, world, p); drawOnProp(c, world, p, area.id);
    }
  }

  /** A prop as a flat picture: a tree that has been cut, is falling or is a stump is the timber view's to draw; anything else is its sprite. */
  private paintProp(c: Ctx, world: World, p: Prop): void {
    if (!this.looks.timber.draw(c, world, world.mage.area, p)) sprite(c, propSprite(world, p), p.x - p.foot.x, p.y - p.foot.y);
  }
}

/** The props of the area he is in, with the piece of furniture he is floating over the square of floor it would be set down on. */
function propsHere(world: World): readonly Prop[] {
  const props = areaHere(world).props, up = floating(world);
  return up ? [...props, up] : props;
}

/** The props here painted into the ground (shapes.ts `ground`), each with the sprite it shows now. */
function groundProps(world: World): Array<{ prop: Prop; sprite: string }> {
  const out: Array<{ prop: Prop; sprite: string }> = [];
  for (const prop of propsHere(world)) { const path = propSprite(world, prop); if (inGround(path)) out.push({ prop, sprite: path }); }
  return out;
}
