// How a figure (engine/figureFile.ts) moves: for each clip and how far through it (`k`, 0 to 1), how much every bone is
// turned, moved and stretched from the way it stands. Pure numbers, so the same poses drive the figures on the HD
// stage, as smooth as the screen refreshes, and the sprite sheets baked from them (art-src/forge/sprites.ts).
//
// Turns are in degrees, about the bone's own joint: `rx` tips it (above 0 forward for what stands, back for what
// hangs), `ry` turns it (above 0 toward the viewer's right), `rz` rolls it. Bones a figure lacks are passed over.
import type { P3 } from '../engine/figureFile';

export interface Move { rx?: number; ry?: number; rz?: number; x?: number; y?: number; z?: number; sx?: number; sy?: number; sz?: number }
export type Pose = Record<string, Move>;

const TAU = Math.PI * 2;
const sin = (k: number): number => Math.sin(k * TAU), cos = (k: number): number => Math.cos(k * TAU);
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** Eased from 0 to 1 as `k` goes from `a` to `b`. */
const ease = (k: number, a = 0, b = 1): number => { const t = clamp((k - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Up and back down again between `a` and `b`. */
const hump = (k: number, a = 0, b = 1): number => Math.sin(clamp((k - a) / (b - a)) * Math.PI);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Arm B with whatever it holds: the tool is turned back so it stays `tilt` degrees off upright however the arm goes. */
function hold(p: Pose, rx: number, rz: number, fore: number, tilt = 0, side = 0): void {
  p.armB = { rx, rz }; p.foreB = { rx: fore }; p.tool = { rx: tilt - rx - fore, rz: side - rz };
}
/** Legs and body of a walk (a `peg` has no legs, so it hops and rocks); `far` is how long the stride is (1 is his usual). */
function stride(k: number, far = 1): Pose {
  const s = sin(k);
  return {
    peg: { y: Math.abs(s) * 3.4 * far, rz: s * 9 * far }, hips: { y: Math.abs(cos(k)) * 1.3 * far, rz: s * 2 }, legA: { rx: s * 34 * far, y: Math.max(0, cos(k)) * 1.8 * far }, legB: { rx: -s * 34 * far, y: Math.max(0, -cos(k)) * 1.8 * far },
    skirt: { rx: 0, rz: s * 4 * far, ry: s * 6 * far }, torso: { rx: 4 * far, ry: -s * 6 * far }, head: { rx: -2, ry: s * 4 * far, rz: -s * 2 }, armA: { rx: -s * 30 * far, rz: -6 }, foreA: { rx: -14 * far },
    tip: { rx: -8 - Math.abs(cos(k - 0.1)) * 10, rz: sin(k - 0.15) * 8 }, tail: { rx: 14 + Math.abs(cos(k - 0.12)) * 12, rz: sin(k - 0.15) * 14 },
  };
}
/** Breathing. */
const breathe = (k: number): Pose => ({ torso: { y: sin(k) * 0.35, sy: 1 + sin(k) * 0.012 }, head: { y: sin(k - 0.08) * 0.3 }, armA: { rz: -4 - sin(k) * 2 }, tip: { rx: sin(k - 0.2) * 4, rz: sin(k - 0.1) * 3 }, tail: { rx: sin(k - 0.2) * 5 }, skirt: { rz: sin(k) * 0.8 } });

/** Anyone who walks on two legs: the mage and the villagers. */
function people(clip: string, k: number): Pose {
  const s = sin(k);
  switch (clip) {
    case 'walk': { const p = stride(k); hold(p, s * 16, 5, -12, 4 + s * 5); return p; }
    case 'carryWalk': case 'carryIdle': {
      const p = clip === 'carryWalk' ? stride(k, 0.85) : breathe(k);
      p.armA = { rx: -158, rz: 14 }; p.foreA = { rx: -14 }; p.armB = { rx: -158, rz: -14 }; p.foreB = { rx: -14 }; p.tool = { sx: 0, sy: 0, sz: 0 };
      return p;
    }
    case 'levitateWalk': case 'levitateIdle': {
      const p = clip === 'levitateWalk' ? stride(k, 0.8) : breathe(k), b = s * 4;
      p.armA = { rx: -82 + b, rz: 12 }; p.foreA = { rx: -10 }; p.armB = { rx: -82 - b, rz: -12 }; p.foreB = { rx: -10 }; p.tool = { sx: 0, sy: 0, sz: 0 };
      return p;
    }
    // sidestepping round a foe: knees bent, the staff held across, feet that close and part
    case 'guardStep': {
      const p: Pose = { hips: { y: -1.2 + Math.abs(s) * 0.7 }, legA: { rz: -6 - Math.max(0, s) * 20, rx: -10 }, legB: { rz: 6 + Math.max(0, -s) * 20, rx: 8 }, torso: { rx: 9, ry: -16 }, head: { rx: -6, ry: 14 }, armA: { rx: -46, rz: 6 }, foreA: { rx: -34 }, skirt: { rz: s * 4 }, tip: { rx: -6, rz: s * 7 } };
      hold(p, -58, -10, -18, 6, -24); return p;
    }
    // the dodge: a crouch, a long low leap with everything trailing, a landing
    case 'dodge': {
      const up = hump(k, 0.08, 0.82), go = ease(k, 0, 0.3) * (1 - ease(k, 0.7, 1));
      const p: Pose = { root: { y: up * 5 }, hips: { rx: go * 26, y: -1.5 * (1 - up) }, torso: { rx: go * 20 }, head: { rx: -go * 26 }, legA: { rx: go * 62 }, legB: { rx: -go * 48 }, armA: { rx: go * 74, rz: -20 * go }, foreA: { rx: -20 }, skirt: { rx: -go * 20, sy: 1 - go * 0.1 }, tip: { rx: -go * 48 } };
      hold(p, go * 58, 18 * go, -10, go * 78); return p;
    }
    // knocked out: thrown back, down on his back, one last bounce
    case 'knockout': {
      const f = ease(k, 0.08, 0.62), b = hump(k, 0.62, 0.86) * 1.6;
      return { root: { rx: -f * 84, y: f * 5.4 + b, z: 14 * f }, head: { rx: f * 10, rz: f * 12 }, torso: { rx: hump(k, 0, 0.4) * 14 }, armA: { rx: -hump(k, 0, 0.6) * 70, rz: -f * 74 }, armB: { rx: -hump(k, 0, 0.6) * 60, rz: f * 70 }, tool: { rz: f * 40 }, legA: { rz: -f * 14, rx: -hump(k, 0.1, 0.7) * 40 }, legB: { rz: f * 18, rx: -hump(k, 0.1, 0.8) * 30 }, tip: { rx: -hump(k, 0, 0.7) * 30, rz: f * 18 }, tail: { rx: f * 20 } };
    }
    // the throw: the free hand drawn back over the shoulder, then flung out, body behind it
    case 'cast': {
      const back = ease(k, 0, 0.3) * (1 - ease(k, 0.34, 0.52)), out = ease(k, 0.34, 0.52) * (1 - ease(k, 0.84, 1) * 0.5);
      const p: Pose = { hips: { y: -out * 1.2, z: out * 2 - back * 1.2 }, torso: { rx: out * 14 - back * 12, ry: back * -34 + out * 26 }, head: { ry: back * 28 - out * 20, rx: -out * 6 }, armA: { rx: back * 60 - out * 96, rz: -back * 40 }, foreA: { rx: -back * 80 }, legA: { rx: out * 20 - back * 6 }, legB: { rx: -out * 24 }, skirt: { ry: out * 10 }, tip: { rx: back * 14 - out * 22 } };
      hold(p, -20 + out * 34, 14, -20, out * 16); return p;
    }
    // the staff thrust up at the sky, hat and hem streaming
    case 'channel': {
      const u = ease(k, 0, 0.55), q = sin(k * 1.5) * u;
      const p: Pose = { hips: { y: u * 0.8 }, torso: { rx: -u * 7 }, head: { rx: -u * 10 }, armA: { rx: -u * 40, rz: -u * 52 }, foreA: { rx: -u * 30 }, legA: { rz: -u * 7 }, legB: { rz: u * 7 }, skirt: { sx: 1 + u * 0.07, sz: 1 + u * 0.07, rz: q * 2 }, tip: { rx: -u * 16 + q * 6 } };
      hold(p, -u * 142, -u * 8, -u * 12, 0); return p;
    }
    // the staff lifted and driven into the ground, both hands on it
    case 'wallCast': {
      const up = ease(k, 0, 0.36), dn = ease(k, 0.42, 0.56), h = lerp(-up * 128, -52, dn);
      const p: Pose = { hips: { y: up * 1.6 - dn * 4.6 }, torso: { rx: -up * 10 * (1 - dn) + dn * 20 }, head: { rx: -up * 8 + dn * 2 }, armA: { rx: h, rz: up * 32 }, foreA: { rx: -20 * up }, legA: { rx: dn * 22, y: dn * 3.4 }, legB: { rx: -dn * 30, y: dn * 3.4 }, skirt: { sy: 1 - dn * 0.22, sx: 1 + dn * 0.12, sz: 1 + dn * 0.12, y: dn * 0.8 }, tip: { rx: up * 16 - dn * 34 } };
      hold(p, h, -10 * up, -16 * up, 0); return p;
    }
    case 'castWalk': { const p = stride(k, 0.62); p.armA = { rx: -52, rz: -10 }; p.foreA = { rx: -28 }; p.torso = { rx: 8 }; hold(p, -74, -6, -22, 14 + s * 3); return p; }
    case 'castStrafe': {
      const p: Pose = { hips: { y: -0.8 + Math.abs(s) * 0.8, rz: s * 2 }, legA: { rz: -4 - Math.max(0, s) * 18 }, legB: { rz: 4 + Math.max(0, -s) * 18 }, torso: { rx: 7 }, head: { rx: -3 }, armA: { rx: -48, rz: -26 }, foreA: { rx: -26 }, skirt: { rz: s * 5 }, tip: { rz: s * 8 } };
      hold(p, -74, -4, -22, 12, s * 3); return p;
    }
    // something lifted to the mouth, the head tipped back to it, and lowered
    case 'consume': {
      const u = ease(k, 0, 0.32) * (1 - ease(k, 0.74, 1)), q = u * sin(k * 3) * 3;
      const p: Pose = { ...breathe(k), torso: { rx: -u * 5 }, head: { rx: -u * 14 + q }, armA: { rx: -u * 116, rz: u * 34 }, foreA: { rx: -u * 62 } };
      hold(p, 0, 5, -8, 2); return p;
    }
    default: { const p = breathe(k); hold(p, -s, 4 + s, -8, 2); return p; }
  }
}

/** What every monster does the same way: `hurt`, a jolt, and `death`, knocked up and over and gone flat. */
function struck(clip: string, k: number): Pose | null {
  if (clip === 'hurt') { const h = hump(k, 0, 1) * (1 - k * 0.4); return { root: { rx: -h * 20, y: h * 2.4, sy: 1 - h * 0.12, sx: 1 + h * 0.08 }, head: { rx: -h * 22 }, armA: { rz: -h * 60, rx: -h * 30 }, armB: { rz: h * 60, rx: -h * 30 }, wingA: { ry: -h * 40 }, wingB: { ry: h * 40 }, jaw: { rx: h * 20 }, plant: { rx: -h * 30 } }; }
  if (clip === 'death') { const u = hump(k, 0, 0.42), f = ease(k, 0.12, 0.55), q = ease(k, 0.5, 1); return { root: { rx: -f * 78, y: u * 7 + f * 3 * (1 - q), z: f * 5, sy: 1 - q * 0.3, sx: 1 + q * 0.12, sz: 1 - q * 0.55 }, head: { rx: -f * 14, rz: f * 14 }, armA: { rz: -f * 66 }, armB: { rz: f * 66 }, legA: { rx: -f * 30 }, legB: { rx: -f * 16 }, wingA: { ry: -f * 50 }, wingB: { ry: f * 50 }, jaw: { rx: f * 24 } }; }
  return null;
}

/** Small things that waddle on two feet: the Bramble Imp and the Capling. */
function waddler(clip: string, k: number, spits: boolean): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  if (clip === 'walk') return { root: { y: Math.abs(s) * 2.2, rz: s * 7, sy: 1 + Math.abs(s) * 0.04 }, legA: { rx: s * 40 }, legB: { rx: -s * 40 }, armA: { rx: -s * 36, rz: -10 }, armB: { rx: s * 36, rz: 10 }, head: { rz: -s * 6 } };
  if (clip === 'windup') {
    const u = ease(k), t = sin(k * 4) * u;
    return spits ? { root: { sy: 1 - u * 0.2, sx: 1 + u * 0.14, sz: 1 + u * 0.14 }, head: { y: -u * 0.8, sx: 1 + u * 0.1, sz: 1 + u * 0.1, rx: u * 8, rz: t * 2 }, armA: { rz: -u * 40 }, armB: { rz: u * 40 } }
      : { root: { sy: 1 - u * 0.15, sx: 1 + u * 0.08, z: -u * 4, rx: -u * 10 }, armA: { rx: -u * 150, rz: -u * 24 + t * 3 }, armB: { rx: -u * 150, rz: u * 24 - t * 3 }, legA: { rx: -u * 14 }, legB: { rx: u * 14 }, head: { rx: u * 12 } };
  }
  if (clip === 'attack') {
    const o = ease(k, 0, 0.22) * (1 - ease(k, 0.55, 1));
    return spits ? { root: { sy: 1 + o * 0.2, sx: 1 - o * 0.1, sz: 1 - o * 0.1, y: o * 3 }, head: { rx: -o * 20, y: o * 2.6 }, armA: { rz: -o * 70 }, armB: { rz: o * 70 } }
      : { root: { z: o * 9, y: hump(k, 0, 0.5) * 5, rx: o * 24 }, armA: { rx: -o * 74, rz: o * 20 }, armB: { rx: -o * 74, rz: -o * 20 }, legA: { rx: o * 40 }, legB: { rx: o * 26 }, head: { rx: -o * 16 } };
  }
  return { root: { sy: 1 + s * 0.025, sx: 1 - s * 0.015 }, armA: { rz: -6 - s * 6 }, armB: { rz: 6 + s * 6 }, head: { rz: s * 2, y: s * 0.4 } };
}

/** The Lantern Shade: it hangs in the air, and its lantern swings. */
function shade(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  const at: Pose = { root: { y: 2.4 + s * 1.3 }, skirt: { rz: sin(k - 0.2) * 5, sy: 1 + sin(k - 0.1) * 0.05 }, armA: { rz: -s * 5 }, armB: { rz: s * 3 }, tool: { rz: sin(k - 0.25) * 14 } };
  if (clip === 'walk') return { ...at, torso: { rx: 14 }, head: { rx: -8 }, skirt: { rx: 22 + s * 5, rz: sin(k - 0.2) * 7 }, armA: { rx: -26 + s * 10, rz: -8 } };
  if (clip === 'windup') { const u = ease(k), t = sin(k * 5) * u; return { ...at, root: { y: 2.4 + u * 7, sy: 1 + u * 0.06 }, armA: { rx: -u * 160, rz: -u * 20 }, armB: { rx: -u * 150, rz: u * 18 }, tool: { rx: u * 150, rz: t * 9 }, head: { rx: u * 14 }, skirt: { sx: 1 - u * 0.12, sy: 1 + u * 0.1 } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.16) * (1 - ease(k, 0.6, 1)); return { ...at, root: { y: 2.4 * (1 - o) - o, sy: 1 - o * 0.2, sx: 1 + o * 0.14, sz: 1 + o * 0.1 }, torso: { rx: o * 30 }, armA: { rx: -o * 66 }, armB: { rx: -o * 58 }, tool: { rx: o * 30 }, skirt: { sx: 1 + o * 0.3, sz: 1 + o * 0.3, sy: 1 - o * 0.2 } }; }
  if (clip === 'doused') return { root: { y: 0.4 + s * 0.3, sy: 0.93 }, torso: { rx: 14 }, head: { rx: 24 + s * 2, y: -1.4 }, armA: { rz: 6 }, armB: { rz: -4, rx: 8 }, skirt: { sx: 1.08, rz: s * 2 }, tool: { rz: sin(k - 0.2) * 7 } };
  return at;
}

/** Six legs in two sets of three: `far` how far they reach, `k` the beat. */
const scurry = (k: number, far: number): Pose => Object.fromEntries([0, 1, 2].flatMap(i => {
  const a = sin(k + (i % 2) / 2), b = sin(k + (i % 2) / 2 + 0.5);
  return [[`legA${i}`, { ry: a * 24 * far, rz: -Math.max(0, cos(k + (i % 2) / 2)) * 16 * far }], [`legB${i}`, { ry: b * 24 * far, rz: Math.max(0, cos(k + (i % 2) / 2 + 0.5)) * 16 * far }]];
}));
function crab(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  const shut: Pose = { torso: { y: -4.6, sx: 0.9, sz: 0.86 }, shell: { y: -0.6, z: 3.4, sx: 1.12, sy: 1.04, sz: 1.16 }, armA: { ry: 74, rz: 24, sx: 0.72, sy: 0.72, sz: 0.72 }, armB: { ry: -74, rz: -24, sx: 0.72, sy: 0.72, sz: 0.72 } };
  if (clip === 'tuck') { const u = ease(k, 0, 0.8), m = (v = 0, to = 1): number => lerp(to, v, u); return { torso: { y: -4.6 * u, sx: m(0.9), sz: m(0.86) }, shell: { y: -0.6 * u, z: 3.4 * u, sx: m(1.12), sy: m(1.04), sz: m(1.16) }, armA: { ry: 74 * u, rz: 24 * u, sx: m(0.72), sy: m(0.72), sz: m(0.72) }, armB: { ry: -74 * u, rz: -24 * u, sx: m(0.72), sy: m(0.72), sz: m(0.72) } }; }
  if (clip === 'scuttle') return { ...shut, ...scurry(k, 1), root: { y: Math.abs(s) * 0.8, rz: s * 4 } };
  if (clip === 'walk') return { ...scurry(k, 1), root: { y: Math.abs(s), rz: s * 4 }, armA: { rz: s * 8 }, armB: { rz: s * 8 } };
  if (clip === 'windup') { const u = ease(k), t = sin(k * 4) * u; return { root: { y: u * 1.4, z: -u * 3 }, torso: { rx: -u * 14 }, armA: { rz: -u * 34 }, armB: { rz: u * 34 }, foreA: { rz: -u * 26 + t * 6 }, foreB: { rz: u * 26 - t * 6 } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.24) * (1 - ease(k, 0.6, 1)); return { root: { z: o * 8, y: hump(k, 0, 0.4) * 2 }, torso: { rx: o * 14 }, armA: { ry: o * 62, rx: o * 20 }, armB: { ry: -o * 62, rx: o * 20 }, foreA: { rz: o * 30 }, foreB: { rz: -o * 30 } }; }
  if (clip === 'dazed') return { torso: { y: -2.8, rx: 10, rz: s * 4 }, shell: { rz: -s * 5, y: -1 }, armA: { rz: 34, y: -3 }, armB: { rz: -34, y: -3 }, foreA: { rz: 30 }, foreB: { rz: -30 } };
  return { torso: { y: s * 0.6 }, armA: { rz: -s * 5 }, armB: { rz: s * 5 }, foreA: { rz: s * 6 }, foreB: { rz: -s * 6 } };
}
function mite(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  if (clip === 'walk') return { ...scurry(k, 1.1), root: { y: Math.abs(s) * 0.8 }, torso: { rz: s * 3 }, head: { ry: -s * 5 } };
  if (clip === 'windup') { const u = ease(k), t = sin(k * 5) * u; return { torso: { y: -u * 1.6, rx: u * 9, z: -u * 3, rz: t * 2 }, head: { rx: -u * 26, y: u } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.2) * (1 - ease(k, 0.55, 1)); return { root: { y: hump(k, 0, 0.5) * 5, z: o * 9, rx: -o * 10 }, head: { rx: o * 26 }, legA0: { rx: -o * 40 }, legB0: { rx: -o * 40 } }; }
  return { torso: { y: s * 0.5 }, head: { rx: s * 4 } };
}
/** The Drip Slime: all squash and stretch. */
function slime(clip: string, k: number): Pose {
  const s = sin(k), fat = (v: number, y = 0): Move => ({ sy: 1 + v, sx: 1 - v * 0.6, sz: 1 - v * 0.6, y });
  if (clip === 'hurt') { const h = hump(k) * (1 - k * 0.4); return { root: { ...fat(-h * 0.36), rx: -h * 8 } }; }
  if (clip === 'death') { const u = hump(k, 0, 0.35) * 0.25, f = ease(k, 0.3, 1); return { root: { sy: (1 + u) * (1 - f * 0.86), sx: 1 + f * 0.42 - u * 0.4, sz: 1 + f * 0.3 - u * 0.4 }, head: { y: -f * 2 } }; }
  if (clip === 'walk') { const up = Math.max(0, s), dn = Math.max(0, -s); return { root: fat(up * 0.22 - dn * 0.24, up * 4.5), head: { z: up } }; }
  if (clip === 'windup') { const u = ease(k); return { root: { ...fat(-u * 0.32), rx: -u * 6 }, head: { rx: sin(k * 4) * 3 * u, y: u * 0.6 } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.18) * (1 - ease(k, 0.35, 0.9)), r = hump(k, 0.6, 1); return { root: { ...fat(o * 0.42 - r * 0.12), rx: o * 14 } }; }
  return { root: fat(s * 0.06), head: { y: s * 0.5 } };
}
function moth(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  const flap = (a: number, y = 0): Pose => ({ wingA: { ry: a, rz: -a * 0.3 }, wingB: { ry: -a, rz: a * 0.3 }, root: { y } });
  if (clip === 'soaked') return { ...flap(58 + s * 5, -8.6), torso: { rx: 26 }, head: { rx: 14 + s * 3 }, legA: { rx: s * 20 }, legB: { rx: -s * 20 } };
  if (clip === 'windup') { const u = ease(k); return { ...flap(-34 * u + sin(k * 6) * 14, u * 6), torso: { rx: -u * 26 }, head: { rx: u * 18 } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.2) * (1 - ease(k, 0.6, 1)); return { ...flap(o * 62, 2 - o * 9), torso: { rx: o * 46 }, head: { rx: -o * 24 }, hips: { z: o * 9 } }; }
  if (clip === 'walk') return { ...flap(16 + s * 42, 2 - s * 2.4), torso: { rx: 14 }, legA: { rx: 18 + s * 6 }, legB: { rx: 18 - s * 6 } };
  return { ...flap(12 + s * 34, 2 - s * 2), head: { ry: sin(k / 2) * 4 } };
}
function ram(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return { ...q, legA0: { rx: 20 }, legB1: { rx: -20 } };
  if (clip === 'walk') return { root: { y: Math.abs(s) * 0.9 }, torso: { rx: s * 2 }, head: { rx: 5 - s * 5 }, legA0: { rx: s * 32 }, legB1: { rx: s * 32 }, legB0: { rx: -s * 32 }, legA1: { rx: -s * 32 } };
  if (clip === 'windup') { const u = ease(k), paw = Math.max(0, sin(k * 3)) * u; return { root: { z: -u * 5 }, torso: { rx: u * 9 }, head: { rx: u * 34, y: -u * 2 }, legA0: { rx: paw * 44 }, legA1: { rx: -u * 16 }, legB1: { rx: -u * 16 } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.2) * (1 - ease(k, 0.6, 1)); return { root: { z: o * 12, y: hump(k, 0, 0.35) * 2 }, torso: { rx: -o * 8 }, head: { rx: 30 * (1 - o) * (1 - k) - o * 22 }, legA0: { rx: -o * 40 }, legB0: { rx: -o * 40 }, legA1: { rx: o * 40 }, legB1: { rx: o * 40 } }; }
  return { torso: { y: s * 0.4 }, head: { rx: s * 3, ry: sin(k / 2) * 3 } };
}
function toad(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return q;
  if (clip === 'walk') { const up = Math.max(0, s), dn = Math.max(0, -s); return { root: { y: up * 7, rx: -up * 12, sy: 1 + up * 0.08 - dn * 0.12, sx: 1 + dn * 0.07 }, legA: { rx: up * 46 }, legB: { rx: up * 46 }, armA: { rx: -up * 40 }, armB: { rx: -up * 40 }, plant: { rx: -s * 18 } }; }
  if (clip === 'windup') { const u = ease(k); return { torso: { sx: 1 + u * 0.12, sz: 1 + u * 0.12, sy: 1 + u * 0.06 }, head: { rx: -u * 16, y: u }, plant: { rz: sin(k * 3) * 12 * u } }; }
  if (clip === 'attack') { const o = ease(k, 0, 0.2) * (1 - ease(k, 0.55, 1)); return { root: { y: o * 1.6 }, torso: { sy: 1 - o * 0.1 }, head: { rx: -o * 30, y: o * 2 }, plant: { sx: 1 + o * 0.7, sy: 1 + o * 0.7, sz: 1 + o * 0.7 } }; }
  return { torso: { sy: 1 + s * 0.03, sx: 1 + s * 0.02 }, head: { y: s * 0.4 }, plant: { rz: s * 6 } };
}
/** The bosses: slow and heavy. */
function boss(clip: string, k: number): Pose {
  const s = sin(k), q = struck(clip, k);
  if (q) return { ...q, root: { ...q.root, y: (q.root?.y ?? 0) * 0.8 + (clip === 'death' ? 6 * ease(k, 0.12, 0.55) : 0) } };
  if (clip === 'walk') return { root: { rz: s * 5, y: Math.abs(cos(k)) * 1.6 }, legA: { rx: s * 26, y: Math.max(0, cos(k)) * 4 }, legB: { rx: -s * 26, y: Math.max(0, -cos(k)) * 4 }, armA: { rx: -s * 22 }, armB: { rx: s * 22 }, torso: { ry: -s * 8, rx: 4 }, head: { ry: s * 6 }, skirt: { rz: -s * 6 } };
  const u = ease(k), t = sin(k * 5) * u, o = ease(k, 0, 0.18) * (1 - ease(k, 0.62, 1));
  switch (clip) {
    case 'slam-windup': return { torso: { rx: -u * 16, y: u * 2 }, head: { rx: u * 8 }, armA: { rx: -u * 158, rz: -u * 10 + t }, armB: { rx: -u * 158, rz: u * 10 - t }, foreA: { rx: -u * 20 }, foreB: { rx: -u * 20 }, jaw: { rx: u * 14 } };
    case 'slam-attack': return { hips: { y: -o * 5 }, torso: { rx: o * 40 }, head: { rx: -o * 24 }, armA: { rx: -o * 78, rz: o * 8 }, armB: { rx: -o * 78, rz: -o * 8 }, jaw: { rx: o * 26 }, legA: { rx: -o * 10, y: o * 4 }, legB: { rx: -o * 10, y: o * 4 } };
    case 'call-windup': return { torso: { rx: u * 18, y: -u * 3 }, head: { rx: u * 20 }, armA: { rx: -u * 20, rz: u * 16 }, armB: { rx: -u * 20, rz: -u * 16 } };
    case 'call-attack': return { torso: { rx: -o * 18, y: o * 3 }, head: { rx: -o * 34 }, jaw: { rx: o * 34 }, armA: { rz: -o * 76, rx: o * 14 }, armB: { rz: o * 76, rx: o * 14 } };
    case 'stomp-windup': return { hips: { rz: -u * 9 }, legB: { rx: -u * 50, y: u * 11 }, armA: { rz: -u * 34 }, armB: { rz: u * 30, rx: -u * 20 }, torso: { rx: -u * 8 } };
    case 'stomp-attack': return { root: { y: -o }, hips: { y: -o * 3 }, torso: { rx: o * 20 }, head: { rx: -o * 12 }, armA: { rz: -o * 22, rx: o * 26 }, armB: { rz: o * 22, rx: o * 26 }, legA: { y: o * 3, rz: -o * 8 }, legB: { y: o * 3, rz: o * 8 } };
    case 'hurl-windup': return { torso: { rx: -u * 14 }, armA: { rx: -u * 166, rz: u * 16 + t }, armB: { rx: -u * 166, rz: -u * 16 - t }, head: { rx: -u * 10 } };
    case 'hurl-attack': return { torso: { rx: o * 30, z: o * 4 }, armA: { rx: -o * 88 }, armB: { rx: -o * 88 }, head: { rx: -o * 16 }, legA: { rx: -o * 20 }, legB: { rx: o * 14 } };
    default: return { torso: { y: s * 0.9 }, head: { y: sin(k - 0.1) * 0.7 }, armA: { rz: -s * 3 }, armB: { rz: s * 3 }, skirt: { rz: s * 1.5 }, jaw: { rx: 2 + s * 2 } };
  }
}

/** The pose of a figure `k` (0 to 1) of the way through a clip. */
export function figurePose(name: string, clip: string, k: number): Pose {
  switch (name) {
    case 'bramble-imp': return waddler(clip, k, false);
    case 'capling': return waddler(clip, k, true);
    case 'lantern-shade': return shade(clip, k);
    case 'shell-crab': return crab(clip, k);
    case 'rubble-mite': return mite(clip, k);
    case 'drip-slime': return slime(clip, k);
    case 'dusk-moth': return moth(clip, k);
    case 'bark-ram': return ram(clip, k);
    case 'balm-toad': return toad(clip, k);
    case 'briar-mother': case 'slag-golem': return boss(clip, k);
    case 'fen': { const p = people(clip, k); p.torso = { ...p.torso, rx: (p.torso?.rx ?? 0) + 11 }; p.head = { ...p.head, rx: (p.head?.rx ?? 0) - 9 }; return p; }
    default: return people(clip, k);
  }
}

const RAD = Math.PI / 180, STILL: Move = {};
/** Twelve numbers a bone (three rows of four: a turn and a move) that carry a figure's corners to where the pose puts them, written into `out` from bone 0 on. `yaw` turns the whole figure, in degrees. */
export function boneRows(bones: ReadonlyArray<{ name: string; parent: number; at: P3 }>, pose: Pose, yaw: number, out: Float32Array): void {
  // written out number by number: it runs for every bone of every figure, every frame, and must leave nothing to clear up
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    if (!b) continue;
    const m = pose[b.name] ?? STILL, px = b.at[0], py = b.at[1], pz = b.at[2], rx = (m.rx ?? 0) * RAD, ry = (m.ry ?? 0) * RAD, rz = (m.rz ?? 0) * RAD;
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), X = m.sx ?? 1, Y = m.sy ?? 1, Z = m.sz ?? 1;
    // rolled, then tipped, then turned
    const a0 = (cy * cz + sy * sx * sz) * X, a1 = (-cy * sz + sy * sx * cz) * Y, a2 = sy * cx * Z;
    const a3 = cx * sz * X, a4 = cx * cz * Y, a5 = -sx * Z;
    const a6 = (-sy * cz + cy * sx * sz) * X, a7 = (sy * sz + cy * sx * cz) * Y, a8 = cy * cx * Z;
    const tx = px + (m.x ?? 0) - (a0 * px + a1 * py + a2 * pz), ty = py + (m.y ?? 0) - (a3 * px + a4 * py + a5 * pz), tz = pz + (m.z ?? 0) - (a6 * px + a7 * py + a8 * pz);
    const o = i * 12, from = b.parent * 12, top = b.parent < 0, c = top ? Math.cos(yaw * RAD) : 0, s = top ? Math.sin(yaw * RAD) : 0;
    for (let r = 0; r < 3; r++) {
      // the bone it hangs from, or the figure's own turn
      const p0 = top ? (r === 0 ? c : r === 1 ? 0 : -s) : out[from + r * 4] ?? 0, p1 = top ? (r === 1 ? 1 : 0) : out[from + r * 4 + 1] ?? 0, p2 = top ? (r === 0 ? s : r === 1 ? 0 : c) : out[from + r * 4 + 2] ?? 0, p3 = top ? 0 : out[from + r * 4 + 3] ?? 0;
      out[o + r * 4] = p0 * a0 + p1 * a3 + p2 * a6; out[o + r * 4 + 1] = p0 * a1 + p1 * a4 + p2 * a7; out[o + r * 4 + 2] = p0 * a2 + p1 * a5 + p2 * a8;
      out[o + r * 4 + 3] = p0 * tx + p1 * ty + p2 * tz + p3;
    }
  }
}

/** How far a figure is turned to face each way, in degrees: 0 is south, toward the viewer. */
export const YAW: Readonly<Record<string, number>> = { south: 0, 'south-east': 45, east: 90, 'north-east': 135, north: 180, 'north-west': 225, west: 270, 'south-west': 315 };
