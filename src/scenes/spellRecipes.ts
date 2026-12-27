// Every spell's effect as particle emitters (see particles.ts for what each field does). Times are seconds from the
// cast's release, the end of the charge; `hit` emitters run from where a shot lands. Sizes are game pixels, places
// map pixels, written for a caster facing east (the play turns them). The numbers and colours are Claude's picks,
// tuned on the comparison page Wes chose the toon look from.
import type { Emitter } from './particles';

/** Where a spell leaves him, from his feet facing east: ahead, to his side, and up. The glow while he charges is on the staff's own tip instead (`staffTip` in characterView.ts). */
export const STAFF = { ahead: 14, side: 1, h: 33 } as const;
/** How high a shot flies. */
export const SHOT_H = 20;

const E = [1, 0, 0] as const;

/** The rune circle round his feet and the glow on his staff while any spell charges; the circle moves with him. */
export const CAST: Emitter[] = [
  { at: 'feet', carry: true, n: 1, kind: 'light', r: [26, 26], life: 'charge', lifeAdd: 0.15, ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.55, glow: 0.5, fade: 'inout' },
  { at: 'feet', carry: true, n: 1, kind: 'ring', r: [6, 17], grow: 0.22, thick: [1.5, 1.5], life: 'charge', lifeAdd: 0.08, ramp: 'magic', rampFrom: 2, rampTo: 2, glow: 1.4, dashed: true, spin: 1.6, off: [0, 0, 0.6], fade: 'none' },
  { at: 'feet', carry: true, n: 1, kind: 'ring', r: [3, 12], grow: 0.3, thick: [1, 1], life: 'charge', ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.2, off: [0, 0, 0.6], fade: 'none' },
  { at: 'feet', carry: true, n: 5, kind: 'rune', shape: { ring: 15 }, swirl: 1.7, up: [5, 9], size: [5, 5], sj: 0, life: 'charge', ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.6, fade: 'inout' },
  { at: 'feet', carry: true, rate: 36, dur: 'charge', kind: 'spark', shape: { ring: [13, 18] }, up: [14, 30], size: [2, 1], life: [0.3, 0.5], ramp: 'magic', glow: 2 },
  // a small blue flame round the staff's own: a pale ball there, inked like the rest, looked like one more hand
  { at: 'staff', n: 1, follow: true, kind: 'flame', size: [3, 6], grow: 0.2, sj: 0, life: 'charge', lifeAdd: 0.06, ramp: 'magic', rampFrom: 2, rampTo: 1, glow: 2.6, fade: 'none' },
  { at: 'staff', rate: 22, dur: 'charge', kind: 'spark', shape: { sphere: 3 }, spread: 14, size: [2, 1], life: [0.2, 0.35], ramp: 'magic', glow: 2.2 },
];

// a shot's fire trail, shared by the fireballs and the built fire bolts (spellBuilder.ts), scaled by k
export const fireTrail = (k: number): Emitter[] => [
  { at: 'shot', n: 1, follow: true, kind: 'core', size: [10 * k, 10 * k], sj: 0, life: [5, 5], ramp: 'fire', rampFrom: 3, rampTo: 2, glow: 1.8, fade: 'none' },
  { at: 'shot', n: 1, follow: true, kind: 'ember', off: [0.5, 0, 2.2 * k], size: [7 * k, 7 * k], sj: 0, life: [5, 5], ramp: 'fire', rampFrom: 1, rampTo: 4, glow: 2.4, fade: 'none' },
  { at: 'shot', n: 1, follow: true, kind: 'ember', off: [1, 0, 4 * k], size: [3.5 * k, 3.5 * k], sj: 0, life: [5, 5], ramp: 'fire', rampTo: 5, glow: 3, fade: 'none' },
  { at: 'shot', n: 1, follow: true, kind: 'light', r: [22 * k, 22 * k], life: [5, 5], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.4, glow: 0.4, fade: 'none' },
  { at: 'shot', rate: 110 * k, dur: 2, kind: 'ember', shape: { sphere: 3 * k }, dir: [-1, 0, 0], speed: [15, 35], spread: 16, up: [6, 18], drag: 2, size: [4.5 * k, 0.5], life: [0.22, 0.42], ramp: 'fire', rampFrom: 1, glow: 1.6 },
  { at: 'shot', rate: 22 * k, dur: 2, kind: 'puff', shape: { sphere: 2 }, spread: 8, up: [10, 22], size: [2.5 * k, 6 * k], life: [0.4, 0.65], ramp: 'smoke', a: 0.8 },
  { at: 'shot', rate: 30 * k, dur: 2, kind: 'spark', spread: 45, up: [10, 30], grav: 60, size: [1.5, 1], life: [0.2, 0.35], ramp: 'fire', rampFrom: 1, glow: 2, stretch: 1.5 },
];
export const fireHit = (k: number): Emitter[] => [
  { at: 'hit', n: 1, kind: 'ember', size: [14 * k, 2], life: [0.18, 0.18], sj: 0, ramp: 'fire', glow: 2.2 },
  { at: 'hit', n: 1, kind: 'light', r: [18 * k, 38 * k], grow: 0.08, life: [0.45, 0.45], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.6, glow: 0.5 },
  { at: 'hit', n: 1, kind: 'ring', r: [3, 24 * k], thick: [2.5, 0.5], life: [0.28, 0.28], ramp: 'fire', rampFrom: 2, rampTo: 1, glow: 0.8, ground: true },
  { at: 'hit', n: Math.round(34 * k), kind: 'ember', shape: { sphere: 3 }, radial: [10, 30], spread: 95 * k, up: [10, 40], grav: 90, drag: 2.2, size: [4.5 * k, 0.5], life: [0.3, 0.6], ramp: 'fire', glow: 1.9 },
  { at: 'hit', n: Math.round(24 * k), kind: 'spark', spread: 170 * k, up: [30, 80], grav: 260, drag: 1, size: [1.5, 1], life: [0.25, 0.5], ramp: 'fire', glow: 2.4, stretch: 2.2, floor: 'bounce' },
  { at: 'hit', t: 0.05, n: Math.round(10 * k), kind: 'puff', shape: { sphere: 4 }, radial: [14, 34], spread: 14, up: [16, 34], drag: 1.4, size: [4 * k, 10 * k], life: [0.6, 0.95], ramp: 'smoke', a: 0.85 },
];

/** The patch or ring a recipe's numbers were written for: spellBuilder.ts lays it out to the spell's reach today (`fitted`). */
export interface Drawn { dist: number; radius: number }

const ROWS: Array<{ id: string; drawn?: Drawn; fx: Emitter[]; hit?: Emitter[] }> = [
  {
    id: 'fireball',
    fx: fireTrail(1), hit: fireHit(1),
  },
  {
    id: 'sprinkle', drawn: { dist: 30, radius: 26 },
    fx: [
      { at: 'staff', rate: 170, dur: 0.5, kind: 'drop', shape: { sphere: 2 }, dir: [1, 0, 0.25], speed: [60, 105], spread: 26, spreadY: 1.2, up: [15, 40], grav: 280, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.8, stretch: 1.6, floor: 'splash' },
      { at: 'staff', rate: 40, dur: 0.5, kind: 'spark', dir: E, speed: [40, 80], spread: 30, up: [5, 25], grav: 120, size: [1.5, 1], life: [0.25, 0.45], ramp: 'water', glow: 1.8 },
      { at: 'staff', n: 1, kind: 'ember', size: [7, 0], life: [0.25, 0.25], sj: 0, ramp: 'water', rampTo: 2, glow: 2 },
      { at: 'target', t: 0.15, n: 1, kind: 'disc', r: [3, 11], grow: 0.5, life: [1.6, 1.6], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.8, fade: 'out' },
    ],
  },
  {
    id: 'sprout', drawn: { dist: 30, radius: 26 },
    fx: [
      { at: 'target', n: 1, kind: 'ring', r: [2, 22], thick: [2.5, 0.5], life: [0.45, 0.45], ramp: 'green', rampFrom: 1, rampTo: 2, glow: 1.2 },
      { at: 'target', n: 12, kind: 'rock', shape: { disc: 8 }, radial: [10, 30], up: [50, 90], grav: 320, size: [2.5, 2], life: [0.7, 1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
      { at: 'target', n: 7, kind: 'leaf', shape: { disc: 11 }, dir: [0, 0, 1], speed: [60, 80], coil: { r: [1.5, 3], w: [7, 10] }, drag: 3.4, size: [3, 3], sj: 0.2, life: [1.1, 1.3], ramp: 'leaf', rampTo: 1, trail: 14, width: [2.4, 3], fade: 'out' },
      { at: 'target', t: 0.08, n: 14, kind: 'leaf', shape: { disc: 8 }, radial: [10, 25], up: [40, 70], grav: 50, drag: 1.6, swirl: [2, 4], size: [3, 2.5], life: [0.9, 1.3], ramp: 'leaf', spin: [4, 9] },
      { at: 'target', rate: 30, dur: 0.6, kind: 'star', shape: { disc: 16 }, up: [15, 35], size: [3, 1], life: [0.4, 0.7], ramp: 'green', glow: 1.6 },
    ],
  },
  {
    id: 'gust', drawn: { dist: 34, radius: 30 },
    fx: [
      { at: 'staff', n: 9, kind: 'streak', shape: { arc: [16, 70, 0.6] }, off: [0, 0, -14], dir: E, speed: [170, 185], drag: 0.9, size: [0, 0], life: [0.6, 0.66], ramp: 'wind', trail: 14, width: [1.8, 2.4], a: 0.9 },
      { at: 'staff', n: 4, kind: 'streak', shape: { box: [4, 12, 10] }, off: [0, 0, -12], dir: E, speed: [150, 200], drag: 0.9, helix: { r: [2, 5], w: [6, 10], both: true }, size: [0, 0], life: [0.55, 0.65], ramp: 'wind', rampFrom: 1, trail: 12, width: [1.2, 1.6], a: 0.9 },
      { at: 'staff', n: 8, kind: 'leaf', shape: { box: [3, 8, 6] }, off: [0, 0, -14], dir: E, speed: [110, 170], spread: 30, up: [10, 30], drag: 2, grav: 60, size: [2.5, 2], life: [0.5, 0.8], ramp: 'leaf', spin: [6, 12] },
      { at: 'feet', n: 6, kind: 'puff', shape: { disc: 4 }, off: [8, 0, 1], dir: E, speed: [40, 70], spread: 20, spreadH: 0.3, drag: 3, size: [3, 7], life: [0.4, 0.6], ramp: 'cloud', rampFrom: 1, a: 0.75 },
    ],
  },
  {
    id: 'great-fireball',
    fx: [...fireTrail(1.6), { at: 'shot', rate: 14, dur: 2, kind: 'ember', shape: { ring: 7 }, swirl: [10, 14], size: [3.5, 1], life: [0.2, 0.3], ramp: 'fire', glow: 2.4 }],
    hit: [...fireHit(1.6), { at: 'hit', t: 0.08, n: 1, kind: 'ring', r: [6, 44], thick: [2, 0.5], life: [0.45, 0.45], ramp: 'fire', rampFrom: 2, rampTo: 2, glow: 1.2, ground: true }],
  },
  {
    id: 'downpour', drawn: { dist: 40, radius: 44 },
    fx: [
      { at: 'target', n: 14, kind: 'puff', shape: { box: [22, 8, 3] }, off: [0, 0, 42], spread: 4, size: [7, 11], grow: 0.35, life: [1.8, 2.1], ramp: 'cloud', rampFrom: 1, a: 0.95, fade: 'inout' },
      { at: 'target', n: 8, kind: 'puff', shape: { box: [16, 6, 2] }, off: [0, 2, 47], spread: 3, size: [6, 9], grow: 0.35, life: [1.8, 2.1], ramp: 'steam', a: 0.95, fade: 'inout' },
      { at: 'target', t: 0.25, rate: 210, dur: 1.3, kind: 'drop', shape: { box: [22, 9, 2] }, off: [0, 0, 37], dir: [0, 0, -1], speed: [230, 270], size: [1.5, 1.5], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.7, stretch: 2.4, floor: 'splash' },
      { at: 'target', t: 0.3, n: 1, kind: 'disc', r: [4, 20], grow: 1, life: [2.2, 2.2], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.8, fade: 'out' },
    ],
  },
  {
    id: 'overgrowth', drawn: { dist: 40, radius: 44 },
    fx: [
      { at: 'target', n: 1, kind: 'ring', r: [4, 40], thick: [3, 0.5], life: [0.55, 0.55], ramp: 'green', rampFrom: 1, rampTo: 2, glow: 1.3 },
      { at: 'target', n: 12, kind: 'leaf', shape: { ring: [8, 24] }, up: [75, 100], coil: { r: [2.5, 4.5], w: [6, 9] }, drag: 3, size: [3.5, 3.5], sj: 0.2, life: [1.5, 1.8], ramp: 'leaf', rampTo: 1, trail: 24, width: [2.6, 3.4], fade: 'out' },
      { at: 'target', t: 0.1, n: 30, kind: 'leaf', shape: { ring: [4, 14] }, radial: [8, 18], up: [30, 60], swirl: [3, 5], drag: 0.8, grav: 25, size: [3, 2.5], life: [1, 1.5], ramp: 'leaf', spin: [5, 10] },
      { at: 'target', n: 18, kind: 'rock', shape: { disc: 18 }, radial: [10, 30], up: [60, 100], grav: 320, size: [2.5, 2], life: [0.8, 1.1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
      { at: 'target', rate: 45, dur: 0.9, kind: 'star', shape: { disc: 32 }, up: [15, 40], size: [3, 1], life: [0.4, 0.7], ramp: 'green', glow: 1.6 },
    ],
  },
  {
    id: 'gale', drawn: { dist: 40, radius: 40 },
    fx: [
      { at: 'staff', n: 11, kind: 'streak', shape: { arc: [24, 72, 0.6] }, off: [0, 0, -14], dir: E, speed: [240, 260], drag: 1.2, size: [0, 0], life: [0.5, 0.58], ramp: 'wind', rampFrom: 1, trail: 14, width: [1.8, 2.4], a: 0.85 },
      { at: 'staff', t: 0.14, n: 9, kind: 'streak', shape: { arc: [18, 72, 0.6] }, off: [0, 0, -14], dir: E, speed: [230, 250], drag: 1.2, size: [0, 0], life: [0.45, 0.52], ramp: 'wind', rampFrom: 1, trail: 12, width: [1.6, 2.1], a: 0.85 },
      { at: 'staff', rate: 24, dur: 0.35, kind: 'streak', off: [0, 0, -14], shape: { box: [2, 3, 3] }, dir: E, speed: [200, 260], drag: 1.5, helix: { r: [6, 14], w: [9, 13] }, size: [0, 0], life: [0.4, 0.55], ramp: 'wind', rampFrom: 1, trail: 11, width: [1.2, 1.8], a: 0.85 },
      { at: 'staff', rate: 50, dur: 0.4, kind: 'leaf', shape: { box: [3, 10, 8] }, off: [0, 0, -14], dir: E, speed: [140, 210], spread: 30, up: [10, 40], drag: 1.6, grav: 60, size: [2.5, 2], life: [0.6, 0.9], ramp: 'leaf', spin: [8, 14] },
      { at: 'staff', rate: 30, dur: 0.4, kind: 'grain', shape: { box: [3, 10, 8] }, off: [0, 0, -18], dir: E, speed: [160, 230], spread: 30, size: [1.5, 1.5], life: [0.4, 0.6], ramp: 'sand', drag: 1 },
      { at: 'feet', n: 12, kind: 'puff', shape: { disc: 6 }, off: [10, 0, 1], dir: E, speed: [60, 110], spread: 25, spreadH: 0.3, drag: 2.6, size: [4, 9], life: [0.5, 0.8], ramp: 'cloud', rampFrom: 1, a: 0.8 },
    ],
  },
  {
    id: 'steam', drawn: { dist: 0, radius: 44 },
    fx: [
      { at: 'feet', n: 1, kind: 'ring', r: [6, 44], thick: [2.5, 0.5], life: [0.4, 0.4], ramp: 'steam', glow: 0.5 },
      { at: 'feet', n: 1, kind: 'light', r: [20, 44], life: [0.6, 0.6], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.45, glow: 0.4 },
      { at: 'feet', n: 44, kind: 'puff', shape: { ring: [4, 10] }, off: [0, 0, 4], hJ: [0, 8], radial: [55, 95], drag: 2.8, up: [10, 30], size: [6, 17], grow: 0.5, life: [1, 1.5], ramp: 'steam', a: 0.95 },
      { at: 'feet', t: 0.1, n: 22, kind: 'puff', shape: { ring: [6, 14] }, off: [0, 0, 10], hJ: [0, 10], radial: [25, 50], drag: 2, up: [18, 36], size: [6, 14], grow: 0.5, life: [1, 1.4], ramp: 'cloud', a: 0.9 },
      { at: 'feet', n: 10, kind: 'ember', shape: { ring: 8 }, off: [0, 0, 4], radial: [40, 70], up: [20, 40], drag: 2, size: [3, 0.5], life: [0.3, 0.5], ramp: 'fire', rampFrom: 1, glow: 1.8 },
      { at: 'feet', n: 14, kind: 'drop', shape: { ring: 8 }, off: [0, 0, 6], radial: [30, 60], up: [50, 90], grav: 260, size: [1.5, 1.5], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
    ],
  },
  {
    id: 'magma',
    fx: [
      { at: 'shot', n: 1, follow: true, kind: 'rock', size: [9, 9], sj: 0, life: [5, 5], ramp: 'crust', rampTo: 2, spin: [5, 5], fade: 'none' },
      { at: 'shot', n: 1, follow: true, kind: 'ember', off: [0.5, 0, 3], size: [6, 6], sj: 0, life: [5, 5], ramp: 'magma', rampFrom: 1, rampTo: 4, glow: 2.2, fade: 'none' },
      { at: 'shot', n: 1, follow: true, kind: 'light', r: [22, 22], life: [5, 5], ramp: 'magma', rampFrom: 2, rampTo: 3, a: 0.5, glow: 0.6, fade: 'none' },
      { at: 'shot', rate: 26, dur: 3, kind: 'drop', shape: { sphere: 3 }, spread: 10, grav: 260, size: [2.5, 2.5], life: [2, 2], ramp: 'magma', rampFrom: 1, rampTo: 3, glow: 1.6, stretch: 0.8, floor: 'splash', splash: 'magma', splashSize: 0.8 },
      { at: 'shot', rate: 50, dur: 3, kind: 'ember', shape: { sphere: 3 }, dir: [-1, 0, 0], speed: [10, 20], spread: 10, up: [5, 15], drag: 2, size: [3, 0.5], life: [0.25, 0.4], ramp: 'magma', rampFrom: 1, glow: 1.8 },
      { at: 'shot', rate: 20, dur: 3, kind: 'puff', shape: { sphere: 2 }, spread: 6, up: [12, 24], size: [3, 7], life: [0.5, 0.8], ramp: 'smoke', rampFrom: 1, a: 0.85 },
    ],
    hit: [
      { at: 'hit', n: 1, kind: 'ember', size: [14, 2], life: [0.2, 0.2], sj: 0, ramp: 'magma', glow: 2.8 },
      { at: 'hit', n: 1, kind: 'light', r: [20, 38], grow: 0.08, life: [0.5, 0.5], ramp: 'magma', rampFrom: 2, rampTo: 3, a: 0.75, glow: 0.8 },
      { at: 'hit', n: 1, kind: 'disc', ground: true, r: [4, 14], grow: 0.2, life: [1.8, 1.8], ramp: 'magma', rampFrom: 1, a: 1 },
      { at: 'hit', n: 1, kind: 'ring', ground: true, r: [3, 24], thick: [3, 0.5], life: [0.35, 0.35], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.3 },
      { at: 'hit', n: 12, kind: 'rock', shape: { sphere: 4 }, spread: 70, up: [50, 100], grav: 320, size: [3, 1.6], life: [0.7, 1.1], ramp: 'magma', rampFrom: 1, rampTo: 3, glow: 1.5, floor: 'bounce', spin: [4, 9] },
      { at: 'hit', n: 22, kind: 'drop', shape: { sphere: 3 }, spread: 90, up: [40, 90], grav: 300, size: [2, 2], life: [2, 2], ramp: 'magma', rampFrom: 1, rampTo: 3, glow: 1.8, stretch: 1, floor: 'splash', splash: 'magma', splashSize: 0.7 },
      { at: 'hit', t: 0.05, n: 10, kind: 'puff', shape: { sphere: 4 }, radial: [10, 30], spread: 12, up: [15, 30], drag: 1.4, size: [4, 9], life: [0.7, 1], ramp: 'smoke', a: 0.6 },
    ],
  },
  {
    id: 'flame-gust', drawn: { dist: 38, radius: 34 },
    fx: [
      { at: 'staff', rate: 260, dur: 0.55, kind: 'ember', shape: { sphere: 2 }, off: [0, 0, -8], dir: E, speed: [140, 200], spread: 36, spreadH: 0.6, up: [0, 18], drag: 2.2, size: [3, 9], life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.8 },
      { at: 'staff', rate: 26, dur: 0.55, kind: 'puff', shape: { sphere: 3 }, off: [34, 0, -4], dir: E, speed: [50, 90], spread: 20, up: [15, 30], drag: 2, size: [3, 9], life: [0.5, 0.8], ramp: 'smoke', a: 0.85 },
      { at: 'staff', rate: 30, dur: 0.5, kind: 'streak', shape: { box: [2, 8, 8] }, off: [0, 0, -8], dir: E, speed: [180, 240], drag: 2, helix: { r: [3, 9], w: [8, 12], both: true }, size: [0, 0], life: [0.3, 0.45], ramp: 'fire', rampTo: 3, trail: 8, width: [1.2, 2], glow: 1.4 },
      { at: 'staff', rate: 40, dur: 0.55, kind: 'spark', off: [0, 0, -8], dir: E, speed: [140, 200], spread: 60, up: [10, 40], grav: 80, size: [1.5, 1], life: [0.25, 0.45], ramp: 'fire', glow: 2.4, stretch: 1.6 },
      { at: 'target', n: 1, kind: 'light', r: [24, 40], life: [0.8, 0.8], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.6, glow: 0.6, fade: 'inout' },
    ],
  },
  {
    id: 'heal', drawn: { dist: 0, radius: 40 },
    fx: [
      { at: 'feet', n: 1, kind: 'light', r: [16, 34], life: [1.2, 1.2], ramp: 'heal', rampFrom: 1, rampTo: 2, a: 0.55, glow: 0.6, fade: 'inout' },
      { at: 'feet', n: 1, kind: 'ring', r: [4, 38], thick: [3, 0.5], life: [0.6, 0.6], ramp: 'heal', rampFrom: 1, rampTo: 1, glow: 1.4 },
      { at: 'feet', t: 0.18, n: 1, kind: 'ring', r: [4, 30], thick: [2, 0.5], life: [0.6, 0.6], ramp: 'heal', rampFrom: 1, rampTo: 1, glow: 1.4 },
      { at: 'feet', t: 0.1, n: 11, kind: 'plus', shape: { disc: 20 }, off: [0, 0, 4], hJ: [0, 20], up: [16, 26], drag: 0.6, size: [7, 7], sj: 0.1, life: [0.9, 1.3], ramp: 'heal', rampFrom: 1, rampTo: 1, glow: 1.6 },
      { at: 'feet', rate: 50, dur: 0.9, kind: 'star', shape: { disc: 18 }, up: [20, 40], hJ: [0, 25], size: [3, 1], life: [0.4, 0.7], ramp: 'heal', glow: 2 },
      { at: 'feet', n: 10, kind: 'leaf', shape: { ring: 12 }, swirl: [2.5, 3.5], up: [18, 30], size: [2.5, 2], life: [1, 1.4], ramp: 'leaf', spin: [4, 8], fade: 'out' },
    ],
  },
  {
    id: 'mist', drawn: { dist: 0, radius: 56 },
    fx: [
      { at: 'feet', n: 26, kind: 'puff', shape: { disc: 52 }, off: [0, 0, 3], hJ: [0, 7], radial: [4, 12], spread: 6, spreadH: 0.2, size: [7, 13], life: [1.7, 2.3], ramp: 'steam', a: 0.5, fade: 'inout' },
      { at: 'feet', t: 0.1, rate: 160, dur: 1.4, kind: 'drop', shape: { disc: 56 }, off: [0, 0, 34], hJ: [0, 8], dir: [0.3, 0, -1], speed: [60, 80], spread: 8, size: [1, 1], sj: 0, life: [2, 2], ramp: 'water', rampTo: 2, glow: 0.8, stretch: 1, floor: 'die' },
      { at: 'feet', n: 6, kind: 'streak', shape: { ring: [26, 40] }, off: [0, 0, 10], hJ: [0, 10], swirl: [1.8, 2.4], size: [0, 0], life: [0.9, 1.2], ramp: 'wind', trail: 14, width: [1.2, 1.8], glow: 0.4 },
      { at: 'feet', rate: 30, dur: 1.2, kind: 'star', shape: { disc: 48 }, off: [0, 0, 6], hJ: [0, 20], up: [4, 10], size: [2.5, 1], life: [0.3, 0.6], ramp: 'water', glow: 1.6 },
    ],
  },
  {
    id: 'sandstorm', drawn: { dist: 0, radius: 48 },
    fx: [
      { at: 'feet', rate: 260, dur: 0.8, kind: 'grain', shape: { ring: [6, 12] }, off: [0, 0, 2], hJ: [0, 10], swirl: [5, 7], radial: [35, 55], drag: 0.6, up: [15, 50], grav: 20, size: [1.5, 1.5], sj: 0.4, life: [0.7, 1.1], ramp: 'sand' },
      { at: 'feet', rate: 55, dur: 0.7, kind: 'puff', shape: { ring: [8, 14] }, off: [0, 0, 3], hJ: [0, 12], swirl: [3, 4], radial: [30, 45], drag: 0.8, up: [6, 16], size: [5, 12], grow: 0.4, life: [0.8, 1.1], ramp: 'sand', a: 0.8 },
      { at: 'feet', n: 9, kind: 'streak', shape: { ring: [10, 16] }, off: [0, 0, 4], hJ: [0, 24], swirl: [6, 7], radial: [25, 40], drag: 0.6, size: [0, 0], life: [0.6, 0.8], ramp: 'sand', trail: 10, width: [1.4, 2.2], glow: 0.2 },
      { at: 'feet', n: 12, kind: 'rock', shape: { ring: 8 }, radial: [60, 100], up: [40, 70], grav: 300, size: [2.5, 2], life: [0.8, 1.1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [5, 10] },
      { at: 'feet', n: 1, kind: 'ring', r: [8, 48], thick: [2, 0.5], life: [0.45, 0.45], ramp: 'sand', a: 0.8 },
    ],
  },
];

/** A spell's effect: what plays as it is cast (at his feet, his staff, the middle of a spray, or on its shot), and where a shot lands. */
export interface Recipe { fx: Emitter[]; hit: Emitter[]; drawn?: Drawn }
export const RECIPES: ReadonlyMap<string, Recipe> = new Map(ROWS.map(r => [r.id, { fx: r.fx, hit: r.hit ?? [], ...(r.drawn ? { drawn: r.drawn } : {}) }]));
