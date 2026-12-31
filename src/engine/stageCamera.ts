// The stage's camera (diorama.ts): where it stands for a place of the flat game's camera, where a point of the map lands on the
// screen and which point of the map a point of the screen shows, and which part of the map a frame can show at all.
//
// It asks nothing of the graphics card, so the sums can be tried without one. Places are in MAP pixels, as everywhere on the stage.
import { Camera, Matrix4, PerspectiveCamera, Plane, Ray, Vector3 } from 'three';
import { COS, FOV, SIN } from './stageLists';

/**
 * How a shot of a cutscene looks at the stage, where it differs from play: how steeply it looks down and how far it has
 * swung round the middle of the view (degrees; above 0 the camera stands to the east of it, looking west). gridW by gridH
 * is the ink's pixel grid, which stays as it is while a shot closes in, so its picture is not made anew every frame.
 */
export interface Lens { pitch: number; turn: number; gridW: number; gridH: number }
/** Where the flat game's camera is: its top-left corner and size in game pixels. */
export interface Cam { x: number; y: number; viewW: number; viewH: number; lens?: Lens }
/** A part of the map, from (x0, y0) to (x1, y1). */
export interface Part { x0: number; y0: number; x1: number; y1: number }

/** How much more than the screen shows counts as seen on every side, for what reads the ground beside it (soft shadows, and the sheet that floats over it) and for what sways into view. */
const EDGE = 24;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

export class StageCamera {
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 2);
  /** The camera the picture of the ground's shadows is made with: the same, but seeing further down (see `shadeAt` in shaders/common.ts). */
  readonly below = new Camera();
  /** The flat game's camera this frame. */
  cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  /** How far it stands from the middle of the view, in scene units: the particles size themselves by it. */
  far = 100;
  // kept for reuse, so a frame makes nothing new
  private readonly v = new Vector3(); private readonly ray = new Ray(); private readonly squeeze = new Matrix4();

  constructor() {
    // Three.js works out where a camera is again for each `render`, and a frame has two dozen: this one is placed once a frame (`begin`)
    this.camera.matrixWorldAutoUpdate = this.below.matrixWorldAutoUpdate = this.below.matrixAutoUpdate = false;
  }

  /**
   * Stand it for this frame: `far` back from the middle of the view, looking down at it, PITCH degrees below level (or as a
   * shot has it). The stretch stays PITCH's own, so a lower camera shows things a little taller and the ground flatter, as it should.
   */
  begin(cam: Cam): void {
    this.cam = cam;
    const D = this.far = cam.viewH / 2 * (1 / Math.tan(FOV * Math.PI / 360)), c = this.camera;
    c.near = D * 0.3; c.far = D * 4.5; c.aspect = cam.viewW / cam.viewH;
    c.updateProjectionMatrix();
    c.matrixWorldAutoUpdate = true;
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / SIN, lens = cam.lens;
    if (lens) {
      const p = lens.pitch * Math.PI / 180, q = lens.turn * Math.PI / 180;
      c.position.set(tx + D * Math.cos(p) * Math.sin(q), D * Math.sin(p), tz + D * Math.cos(p) * Math.cos(q));
    } else c.position.set(tx, D * SIN, tz + D * COS);
    c.lookAt(tx, 0, tz);
    c.updateMatrixWorld();
    c.matrixWorldAutoUpdate = false;
  }

  /**
   * Where a point of the map lands on the screen, in game pixels (the middle of the screen is where the flat game puts
   * it), `up` above flat ground. As the shaders draw it (`STRAIGHT`): straight above the point of flat ground under it.
   */
  project(x: number, y: number, up: number): { x: number; y: number } {
    const sx = this.v.set(x, 0, y / SIN).project(this.camera).x;
    const sy = this.v.set(x, up / COS, y / SIN).project(this.camera).y;
    return { x: (sx * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - sy * 0.5) * this.cam.viewH };
  }

  /** The point of flat ground under a point of the screen (game pixels), or null above the horizon. */
  ground(sx: number, sy: number): { x: number; y: number } | null {
    const c = this.camera, ray = this.ray;
    this.v.set(sx / this.cam.viewW * 2 - 1, 1 - sy / this.cam.viewH * 2, 0.5).unproject(c);
    ray.origin.copy(c.position); ray.direction.copy(this.v).sub(c.position).normalize();
    const hit = ray.intersectPlane(GROUND, this.v);
    return hit ? { x: hit.x, y: hit.z * SIN } : null;
  }

  /** How far from the camera a point `up` above flat ground is, along its view, in scene units. */
  depth(x: number, y: number, up: number): number { return -this.v.set(x, up / COS, y / SIN).applyMatrix4(this.camera.matrixWorldInverse).z; }

  /** The x a thing `up` above flat ground is drawn at when it is drawn straight above its foot (`STRAIGHT`): nearer the middle of the screen the higher it is. For the particles, which are not drawn that way themselves. */
  aside(x: number, y: number, up: number): number {
    const c = this.cam;
    if (!up || c.lens?.turn) return x;
    const mid = c.x + c.viewW / 2, far = this.far - COS * (y - c.y - c.viewH / 2) / SIN;
    return mid + (x - mid) * (1 - SIN * up / COS / far);
  }

  /** How far below the screen ground can lie and still show on it, because it stands up to `max` high, as a share of the screen's height. */
  under(max: number): number { return max * 1.2 / this.cam.viewH; }

  /** Have `below` see `k` of the screen's height further down than the camera does. */
  lookBelow(k: number): void {
    const { camera: c, below: b } = this;
    this.squeeze.set(1, 0, 0, 0, 0, 1 / (1 + k), 0, k / (1 + k), 0, 0, 1, 0, 0, 0, 0, 1);
    b.projectionMatrix.multiplyMatrices(this.squeeze, c.projectionMatrix);
    b.matrixWorld.copy(c.matrixWorld); b.matrixWorldInverse.copy(c.matrixWorldInverse);
  }

  /**
   * The part of the map whose ground this frame can show, when it stands up to `max` high: what lies under the corners of the
   * screen if it is level, and further down what is raised into view. A cutscene's shot may look from anywhere, so it gets all of it.
   */
  seen(max: number): Part {
    const { viewW, viewH, lens } = this.cam, foot = viewH * (1 + this.under(max));
    const nw = this.ground(0, 0), ne = this.ground(viewW, 0), sw = this.ground(0, foot), se = this.ground(viewW, foot);
    if (lens || !nw || !ne || !sw || !se) return { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
    return { x0: Math.min(nw.x, sw.x) - EDGE, y0: Math.min(nw.y, ne.y) - EDGE, x1: Math.max(ne.x, se.x) + EDGE, y1: Math.max(sw.y, se.y) + EDGE };
  }
}
