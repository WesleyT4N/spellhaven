// Tall grass on the stage: every tuft is one instance of a small bunch of tapered blades, so a whole meadow is two
// draws (the ink behind the blades, then the blades). It is drawn with the toon particles (toonFx.ts), by the same
// depth as everything else, so whoever wades into it is hidden to the knee.
//
// The tufts are kept here and planted afresh only when the meadow changes (`clear`, `plant`, `done`). The graphics card has
// those the view can show (`within`), and is given others only now and then as he walks. What moves is worked out there from
// a few numbers a frame: the wind, a breeze that lays it over, and one pair of feet that part it.
import type { Part } from './stageCamera';
import { ReadyPart, type Spread } from './stageSeen';
import { DoubleSide, Float32BufferAttribute, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, type Group, type IUniform } from 'three';

const MOST = 4096, BLADES = 6;
/** How far from the middle of its tuft a blade reaches at most, leaning over in a breeze. */
const BLADE = 32;
/** Numbers kept for each tuft: its place (x, y), how tall it is, how far burnt, a number of its own, and how high the ground under it stands. */
const TUFT = 6;

const VERT = `precision highp float;
uniform float uTime; uniform vec2 uFeet; uniform vec3 uBreeze; uniform float uInkPass;
in vec4 aBlade; in vec4 iTuft; in vec2 iOwn;
out float vUp; out float vShade; out float vBurnt; out float vOwn;
void main(){
  // position.x is the side of the blade (-1 to 1, 0 at its tip), position.y how far up it
  float up = position.y, tall = iTuft.z * (0.72 + 0.28 * aBlade.w), own = iOwn.x * 6.2832;
  float half_ = (1.0 - up * up) * 1.5 + uInkPass * 1.0;
  vec2 root = iTuft.xy + aBlade.xy;
  // it sways in long waves that cross the meadow, and lies over in a breeze
  float wave = sin(uTime * 1.5 - iTuft.x * 0.035 + iTuft.y * 0.02 + own * 0.12) + 0.4 * sin(uTime * 3.7 + own);
  vec2 bend = vec2(aBlade.z * 3.5 + wave * 1.5, 0.0) + uBreeze.xy * uBreeze.z * (6.0 + 2.0 * sin(uTime * 14.0 + own));
  // feet part it
  vec2 away = root - uFeet; float d = length(away * vec2(1.0, 1.4));
  float press = 1.0 - smoothstep(4.0, 17.0, d);
  bend += (d > 0.01 ? away / d : vec2(1.0, 0.0)) * press * 11.0;
  // short growth is stiff
  bend *= min(1.0, tall / 12.0);
  float h = up * (tall * (1.0 - press * 0.45) + uInkPass);
  vec3 p = vec3(root + vec2(position.x * half_, 0.0) + bend * up * up, h + iOwn.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position.z += uInkPass * 0.0012 * gl_Position.w;
  vUp = up; vShade = aBlade.w; vBurnt = iTuft.w; vOwn = iOwn.x;
}`;
const FRAG = `precision highp float;
uniform vec3 uAmb; uniform vec3 uInk; uniform float uInkPass;
in float vUp; in float vShade; in float vBurnt; in float vOwn;
out vec4 o;
void main(){
  if (uInkPass > 0.5) { o = vec4(mix(uInk, vec3(0.33, 0.2, 0.1), 0.35), 0.0); return; }
  // three flat steps from root to tip, and two kinds of blade
  vec3 lo = vec3(0.55, 0.39, 0.15), mid = vec3(0.80, 0.60, 0.24), hi = vec3(0.96, 0.82, 0.45);
  if (vShade > 0.5) { lo = vec3(0.48, 0.42, 0.17); mid = vec3(0.71, 0.61, 0.26); hi = vec3(0.90, 0.78, 0.40); }
  vec3 c = vUp < 0.3 ? lo : vUp < 0.72 ? mid : hi;
  if (vBurnt < -0.5) c = vUp < 0.3 ? vec3(0.17, 0.42, 0.24) : vUp < 0.72 ? vec3(0.28, 0.62, 0.32) : vec3(0.55, 0.84, 0.42);
  c *= 0.94 + 0.12 * vOwn;
  vec3 lit = c * uAmb;
  // fire eats it from the tip down: black, with a glowing edge
  float edge = 1.0 - vBurnt;
  if (vBurnt > 0.0 && vUp > edge) lit = vUp < edge + 0.16 ? vec3(1.0, 0.56, 0.16) : vec3(0.17, 0.13, 0.17);
  o = vec4(lit, 0.0);
}`;

export class TallGrass {
  /** Is the meadow of this frame's area on the stage? Off again at the start of every frame. */
  shown = false;
  /** Every tuft of the meadow, and how many there are. */
  private readonly all = new Float32Array(MOST * TUFT); private n = 0;
  /** The part of the map the graphics card has the tufts of. */
  private readonly near = new ReadyPart();
  private readonly g = new InstancedBufferGeometry();
  private readonly tufts = new Float32Array(MOST * 4); private readonly owns = new Float32Array(MOST * 2);
  private readonly tuftAttr = new InstancedBufferAttribute(this.tufts, 4); private readonly ownAttr = new InstancedBufferAttribute(this.owns, 2);
  private readonly moving = { uTime: { value: 0 }, uFeet: { value: new Vector2(-999, -999) }, uBreeze: { value: [0, 0, 0] } };
  private readonly meshes: Mesh[];

  /** `shared` holds the toon particles' own uniforms for the ink colour and the light in the open, and `lieOf` says how high the ground stands at a point of the map. */
  constructor(root: Group, shared: { uAmb: IUniform; uInk: IUniform }, private readonly lieOf: (x: number, y: number) => number) {
    const pos: number[] = [], blade: number[] = [], index: number[] = [];
    for (let b = 0; b < BLADES; b++) {
      // spread round the middle of the tuft, those at its sides leaning out
      const x = (b - (BLADES - 1) / 2) * 1.9, y = ((b * 5) % BLADES - 2.5) * 1.5, lean = (b - (BLADES - 1) / 2) / 2.5, at = pos.length / 3;
      for (const [side, up] of [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [0, 1]] as const) { pos.push(side, up, 0); blade.push(x, y, lean, ((b * 7) % BLADES) / (BLADES - 1)); }
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4);
    }
    this.g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.g.setAttribute('aBlade', new Float32BufferAttribute(blade, 4));
    this.g.setAttribute('iTuft', this.tuftAttr); this.g.setAttribute('iOwn', this.ownAttr);
    this.g.setIndex(index);
    this.g.instanceCount = 0;
    this.meshes = [1, 0].map(ink => {
      const m = new Mesh(this.g, new ShaderMaterial({
        glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: DoubleSide,
        uniforms: { ...this.moving, uAmb: shared.uAmb, uInk: shared.uInk, uInkPass: { value: ink } },
      }));
      m.frustumCulled = false; m.visible = false;
      root.add(m);
      return m;
    });
  }

  /** Take every tuft away, to plant them afresh. */
  clear(): void { this.n = 0; }
  /**
   * Stand one tuft at (x, y), `tall` pixels high. `burnt` is how far it has burned: 0 fresh, up to 1 black, 2 cold char
   * with no glow left, -1 new green growth. `own` is a number of its own from 0 to 1. Past `MOST` they are left out.
   */
  plant(x: number, y: number, tall: number, burnt: number, own: number): void {
    if (this.n >= MOST) return;
    const a = this.all; let i = this.n++ * TUFT;
    a[i++] = x; a[i++] = y; a[i++] = tall; a[i++] = burnt; a[i++] = own; a[i] = this.lieOf(x, y);
  }
  /** Every tuft is planted. */
  done(): void { this.near.none(); }

  /** Show it this frame: the time in seconds, the feet that part it, and the breeze (a unit vector and how strong, 0 to 1). */
  show(time: number, feet: { x: number; y: number }, breeze: { x: number; y: number; k: number }): void {
    this.shown = this.n > 0;
    this.moving.uTime.value = time;
    this.moving.uFeet.value.set(feet.x, feet.y);
    this.moving.uBreeze.value = [breeze.x, breeze.y, breeze.k];
  }

  /** This frame can show no more than `p` of the map: draw the tufts that can come into that, in the order they were planted. */
  within(p: Part, [w, n, e, s]: Spread): void {
    if (!this.shown) return;
    const { near, all, tufts, owns } = this;
    if (near.moved(p)) {
      let k = 0;
      for (let i = 0; i < this.n * TUFT; i += TUFT) {
        const x = all[i] ?? 0, y = all[i + 1] ?? 0, tall = all[i + 2] ?? 0, lie = all[i + 5] ?? 0, h = lie + tall;
        if (x + BLADE + e * h < near.x0 || x - BLADE - w * h > near.x1 || y + BLADE + s * h < near.y0 || y - BLADE - n * h > near.y1) continue;
        tufts[k * 4] = x; tufts[k * 4 + 1] = y; tufts[k * 4 + 2] = tall; tufts[k * 4 + 3] = all[i + 3] ?? 0;
        owns[k * 2] = all[i + 4] ?? 0; owns[k * 2 + 1] = lie;
        k++;
      }
      this.g.instanceCount = k;
      if (k) for (const a of [this.tuftAttr, this.ownAttr]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; }
    }
    this.shown = this.g.instanceCount > 0;
  }

  /** Just before the toon scene is drawn. */
  ready(): void { for (const m of this.meshes) m.visible = this.shown; }
}
