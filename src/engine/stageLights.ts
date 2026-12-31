// The light on the stage (diorama.ts), as Three.js lights in its lit scene: the sky, the sun or moon, and the lamps, each set
// afresh every frame from the look of the hour and the lights the scene hands over. The shaders get what they need of them besides
// as uniforms (LIT in shaders/common.ts says how the light adds up).
import { AmbientLight, DirectionalLight, PointLight, type Scene } from 'three';
import { must } from '../must';
import type { Cam, Part } from './stageCamera';
import { COS, SIN } from './stageLists';
import type { DioramaLight, DioramaLook } from './stageLook';
import type { OwnUniforms, SharedUniforms } from './stageMaterials';
import { LAMPS } from './stageShaders';

export class StageLights {
  private readonly sky = new AmbientLight(0xffffff, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1);
  /** The lamps: always LAMPS of them, so the shaders never change; those not lit this frame are dark. The first may throw shadows. */
  private readonly lamps: PointLight[] = [];
  /** The lights handed over this frame. */
  private given: DioramaLight[] = [];

  /** `at` is how high the ground stands at a point of the map. */
  constructor(world: Scene, private readonly u: SharedUniforms, private readonly mu: OwnUniforms, private readonly at: (x: number, y: number) => number) {
    world.add(this.sky, this.sun, this.sun.target);
    this.sun.matrixAutoUpdate = false;
    for (let i = 0; i < LAMPS; i++) { const l = new PointLight(0xffffff, 0, 0, 0); l.matrixAutoUpdate = false; this.lamps.push(l); world.add(l); }
  }

  /** A new frame: no lights yet. */
  begin(): void { this.given.length = 0; }
  add(l: DioramaLight): void { this.given.push(l); }

  /**
   * Set the lights for the hour, and the lamps from the lights handed over that reach into the part of the map
   * from (x0, y0) to (x1, y1), whose middle is (mx, my). True if one of them throws shadows.
   */
  set(look: DioramaLook, { x0, y0, x1, y1 }: Part, mx: number, my: number): boolean {
    // in the sun's shadow there is the sky's light alone; the sun brings the rest
    const a = look.ambient, t = look.shadowTint, k = look.shadowAlpha;
    this.sky.color.setRGB(a[0] * (1 - k * (1 - t[0])), a[1] * (1 - k * (1 - t[1])), a[2] * (1 - k * (1 - t[2])));
    this.sun.color.setRGB(a[0] * k * (1 - t[0]), a[1] * k * (1 - t[1]), a[2] * k * (1 - t[2]));
    // the lamps: only those whose light reaches into the view (and below it, where what stands south of the view rises
    // into it), the nearest winning when there are too many, and the nearest that may throw shadows does. Every pixel
    // works out every lamp that is lit, so one out of sight would cost as much as one in it
    const lights = this.given.filter(l => Math.hypot(Math.max(0, x0 - l.x, l.x - x1), Math.max(0, y0 - l.y, l.y - y1)) < l.radius)
      .sort((p, q) => Math.hypot(p.x - mx, p.y - my) - p.radius - (Math.hypot(q.x - mx, q.y - my) - q.radius));
    const first = lights.findIndex(l => l.shadow !== undefined);
    let j = 1;
    for (let i = 0; i < lights.length && j < LAMPS; i++) if (i !== first) this.lamp(j++, lights[i]);
    for (; j < LAMPS; j++) this.lamp(j, undefined);
    this.lamp(0, lights[first]);
    const own = lights[first]?.shadow, ownAt = this.mu.lampCast.uOwn.value;
    if (own) ownAt.set(own.x, own.y, own.r);
    return first >= 0;
  }

  /** The hour's haze and light for the shaders, and the weather's: how hard it rains (0 indoors), the clouds, the wind. */
  weather(look: DioramaLook, rain: number, cam: Cam): void {
    const u = this.u;
    u.uMist.value = look.mist; u.uCloud.value = look.cloud; u.uWet.value = rain; u.uWind.value = look.wind; u.uSkyC.value.fromArray(look.sky);
    const uv = u.uView.value; uv[0] = cam.x; uv[1] = cam.y; uv[2] = cam.viewW; uv[3] = cam.viewH;
    const sc = this.sky.color, su = this.sun.color;
    u.uSkyLight.value.set(sc.r, sc.g, sc.b); u.uSunLight.value.set(su.r, su.g, su.b);
    u.uPlainLight.value.set(sc.r + su.r * 0.7, sc.g + su.g * 0.7, sc.b + su.b * 0.7);
  }

  /** Point the sun: its light leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. */
  aimSun(lean: number, reach: number): void {
    this.sun.matrixWorld.setPosition(-lean, 1 / COS, -reach / SIN);
    this.u.uFall.value.set(lean, reach);
  }

  /** Set lamp i from a light of the scene's, or put it out. */
  private lamp(i: number, d: DioramaLight | undefined): void {
    const l = must(this.lamps[i], 'a lamp'), at = must(this.u.uLampAt.value[i], 'a lamp\'s place');
    if (i === 0) this.u.uLampH.value = d?.h ?? 0;
    if (!d) { l.intensity = 0; l.distance = 0; at.set(0, 0, 0, 0); return; }
    this.u.uLampC.value[i]?.set(d.r, d.g, d.b);
    // it hangs over the ground its holder stands on
    const up = d.h + (d.shadow ? this.at(d.shadow.x, d.shadow.y) : this.at(d.x, d.y));
    l.matrixWorld.setPosition(d.x, up / COS, d.y / SIN); l.color.setRGB(d.r, d.g, d.b); l.intensity = 1;
    // its reach on the map, as far as it may be in the stretched scene (see LIT)
    l.distance = d.radius / SIN;
    // and for the shaders, its place on the map and 1 over its reach there
    at.set(d.x, d.y, up, 1 / d.radius);
  }
}
