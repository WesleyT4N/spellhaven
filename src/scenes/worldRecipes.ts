// The world's effects as toon particle emitters, beside the spells' (spellRecipes.ts; particles.ts says what each
// field does). Every one plays at its 'hit' anchor: where something happened, or the place a steady effect is held.
// Sizes are game pixels, places map pixels; one with a direction is written facing east (a burst can be flipped).
// Bursts play once: hits, puffs, a defense going off. Steady effects run for as long as a view holds them: the fires
// in the hearths, the forge and under the stew pot, smoke off a chimney, drips off wet washing, bubbles in a brew.
// The numbers and colours are Claude's picks, made to match the spells' toon look.
import { HELD, type Emitter } from './particles';

/** An impact: a bright flash, a ring of sparks and bits flying off, in one element's colours. */
const impact = (ramp: Emitter['ramp'], bits: Emitter['kind']): Emitter[] => [
  { at: 'hit', n: 1, kind: 'ember', size: [9, 1], sj: 0, life: [0.14, 0.14], ramp, rampTo: 2, glow: 2.4 },
  { at: 'hit', n: 8, kind: 'spark', spread: 150, spreadH: 0.8, drag: 4, size: [2, 1], life: [0.16, 0.26], ramp, glow: 2.2, stretch: 2.4 },
  { at: 'hit', n: 7, kind: bits, shape: { sphere: 2 }, spread: 90, up: [10, 40], grav: 220, drag: 1.5, size: [2.5, 1], life: [0.3, 0.5], ramp, rampFrom: 1, spin: [6, 12], floor: 'bounce' },
];

/** A fire burning steadily, `k` times the size of the hearth's. Its light is the prop's own (play.ts), not a particle's. */
const fire = (k: number): Emitter[] => [
  // tongues of flame licking up and shrinking away, spread side by side: big orange ones, smaller white-hot ones inside
  { at: 'hit', rate: 18 * k, dur: HELD, kind: 'flame', shape: { box: [4.5 * k, 1.5, 0] }, up: [6 * k, 12 * k], spread: 2, size: [11 * k, 2], sj: 0.25, life: [0.45, 0.7], ramp: 'fire', rampFrom: 2, rampTo: 1, glow: 1.3 },
  { at: 'hit', rate: 12 * k, dur: HELD, kind: 'flame', shape: { box: [2.5 * k, 1, 0] }, off: [0, 1, 1], up: [5 * k, 10 * k], size: [7 * k, 1], sj: 0.2, life: [0.3, 0.48], ramp: 'fire', rampTo: 3, glow: 2 },
  { at: 'hit', rate: 3 + 2 * k, dur: HELD, kind: 'spark', shape: { disc: 3 * k }, off: [0, 0, 8 * k], up: [30, 55], spread: 12, size: [2, 1], life: [0.4, 0.7], ramp: 'fire', glow: 2.2 },
];

/** Smoke rising and drifting a little east: `rate` puffs a second, pale chimney smoke or dark smoke off something burnt. */
const smoke = (rate: number, size: number, spread = 2, sooty = false): Emitter[] => [
  { at: 'hit', rate, dur: HELD, kind: 'puff', shape: { disc: spread }, dir: [1, 0, 0], speed: [3, 6], up: [10, 16], spread: 3, drag: 0.3, size: [size * 0.4, size], life: [1.3, 1.9], ramp: 'cloud', rampFrom: sooty ? 1 : 0, a: 0.85 },
];

/** A barrier dome's radius, and the heights of the hoops round it from the foot up. */
const DOME_R = 28, DOME_HOOPS = [11, 21] as const;
/**
 * A raised barrier: a dome of magic over its ground. A see-through blue bubble with a brighter rim, a dashed ring of
 * runes turning at its foot, hoops of light round it, runes drifting up its skin, glints inside and blue light on
 * the ground. `worn` is how far it has been broken down: each stage loses the highest hoop left, and the bubble
 * dims.
 */
const domeWall = (worn: 0 | 1 | 2): Emitter[] => [
  { at: 'hit', n: 1, follow: true, kind: 'light', r: [42, 42], life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.55, glow: 0.7, fade: 'none' },
  { at: 'hit', n: 1, follow: true, kind: 'dome', ground: true, r: [4, DOME_R], grow: 0.4, life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.26 - worn * 0.07, glow: 1.2, fade: 'none' },
  { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [4, DOME_R], grow: 0.4, thick: [2.4, 2.4], life: [1e6, 1e6], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1.6, dashed: true, spin: [0.5, 0.5], fade: 'none' },
  ...DOME_HOOPS.slice(0, 2 - worn).map((h, j): Emitter => (
    { at: 'hit', n: 1, follow: true, kind: 'ring', off: [0, 0, h], r: [1, Math.sqrt(DOME_R * DOME_R - h * h)], grow: 0.3 + j * 0.12, thick: [1.2, 1.2], life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, glow: 1.3, dashed: j === 0, spin: [-0.4, -0.4], fade: 'none' })),
  { at: 'hit', rate: 3 - worn * 0.8, dur: HELD, kind: 'rune', shape: { ring: DOME_R - 2 }, hJ: [2, 8], up: [6, 10], radial: [-9, -6], size: [5.5, 3], sj: 0, life: [1.2, 1.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.7, fade: 'inout' },
  { at: 'hit', rate: 10 - worn * 3, dur: HELD, kind: 'star', shape: { disc: DOME_R - 8 }, hJ: [2, 14], up: [6, 12], size: [2.6, 0.6], life: [0.6, 1], ramp: 'magic', glow: 1.8 },
];
/** A dome going out, broken or at dawn: its hoops and bubble close to nothing, a ring runs out along the ground and glints scatter. */
const domeWallFall = (worn: 0 | 1 | 2): Emitter[] => [
  ...DOME_HOOPS.slice(0, 2 - worn).map((h): Emitter => (
    { at: 'hit', n: 1, kind: 'ring', off: [0, 0, h], r: [Math.sqrt(DOME_R * DOME_R - h * h), 0.5], thick: [1.4, 0.6], life: [0.4, 0.4], ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.5, fade: 'none' })),
  { at: 'hit', n: 1, kind: 'dome', ground: true, r: [DOME_R, 2], life: [0.4, 0.4], ramp: 'magic', rampFrom: 1, rampTo: 3, a: 0.3, glow: 1.5, fade: 'none' },
  { at: 'hit', n: 1, kind: 'ring', ground: true, r: [DOME_R, DOME_R + 10], thick: [2.4, 0.4], life: [0.35, 0.35], ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.4 },
  { at: 'hit', n: 18, kind: 'star', shape: { disc: DOME_R - 6 }, hJ: [4, 26], radial: [14, 30], up: [10, 26], size: [3, 0.6], life: [0.4, 0.7], ramp: 'magic', glow: 1.8 },
];
/** A barrier set down and asleep until the defense night: its rune ring faint on the ground, turning slowly, a rune lifting off it now and then. */
const domeAsleep: Emitter[] = [
  { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [4, DOME_R], grow: 0.4, thick: [2.4, 2.4], life: [1e6, 1e6], ramp: 'magic', rampFrom: 3, rampTo: 1, glow: 0.8, dashed: true, spin: [0.15, 0.15], fade: 'none' },
  { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [2, DOME_R - 9], grow: 0.4, thick: [1.2, 1.2], life: [1e6, 1e6], ramp: 'magic', rampFrom: 3, rampTo: 1, glow: 0.8, fade: 'none' },
  { at: 'hit', rate: 0.7, dur: HELD, kind: 'rune', shape: { ring: DOME_R - 4 }, hJ: [1, 3], up: [4, 7], size: [4.5, 2.5], sj: 0, life: [1.2, 1.6], ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.2, fade: 'inout' },
];

/**
 * The last mage's old spells (trailView.ts). Whatever one is made of, the same old magic hangs about it: a faint ring
 * turning on the ground, and runes and glints drifting up off it.
 */
const OLD_MAGIC: Emitter[] = [
  { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [2, 13], grow: 0.4, thick: [1.4, 1.4], life: [1e6, 1e6], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1, dashed: true, spin: [0.3, 0.3], fade: 'none' },
  { at: 'hit', rate: 0.8, dur: HELD, kind: 'rune', shape: { ring: 11 }, hJ: [2, 6], up: [7, 11], size: [5, 2.5], sj: 0, life: [1.4, 2], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.5, fade: 'inout' },
  { at: 'hit', rate: 2, dur: HELD, kind: 'star', shape: { disc: 11 }, hJ: [1, 12], up: [5, 9], size: [2.2, 0.6], life: [0.8, 1.3], ramp: 'magic', glow: 1.6 },
];

const BURST_ROWS = {
  /** The wrong spell on one of her old ones: a ring runs out and falls short, and a few glints jump off it. */
  'echo-struck': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 20], thick: [2, 0.5], life: [0.35, 0.35], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 0.9 },
    { at: 'hit', n: 8, kind: 'spark', shape: { disc: 8 }, off: [0, 0, 8], spread: 50, up: [10, 30], grav: 90, size: [2, 1], life: [0.25, 0.45], ramp: 'magic', rampFrom: 1, glow: 1.4 },
  ],
  /** A lesson undone: the old magic lets go, two rings running out and its runes streaming up. */
  'echo-free': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [20, 60], life: [1, 1], ramp: 'magic', rampFrom: 1, rampTo: 2, a: 0.7, glow: 0.8, fade: 'out' },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 52], thick: [3, 0.5], life: [0.6, 0.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6 },
    { at: 'hit', t: 0.12, n: 1, kind: 'ring', ground: true, r: [4, 36], thick: [2, 0.5], life: [0.6, 0.6], ramp: 'magic', rampFrom: 1, rampTo: 2, glow: 1.4, dashed: true },
    { at: 'hit', n: 14, kind: 'rune', shape: { disc: 18 }, hJ: [2, 14], up: [26, 48], drag: 0.8, size: [7, 3], life: [1, 1.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.8, fade: 'inout' },
    { at: 'hit', n: 26, kind: 'star', shape: { disc: 22 }, hJ: [2, 20], up: [16, 46], radial: [6, 22], size: [3.2, 0.6], life: [0.8, 1.4], ramp: 'magic', glow: 1.8 },
  ],
  /** Her seal taking hold again: the rings close in on it instead, and a pillar of light goes up. */
  'seal-mend': [
    { at: 'hit', n: 1, kind: 'light', ground: true, r: [70, 30], life: [1.6, 1.6], ramp: 'magic', rampFrom: 1, rampTo: 2, a: 0.8, glow: 0.9, fade: 'out' },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [70, 26], thick: [1, 3.5], life: [0.7, 0.7], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6 },
    { at: 'hit', t: 0.25, n: 1, kind: 'ring', ground: true, r: [56, 12], thick: [1, 3], life: [0.6, 0.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6, dashed: true },
    { at: 'hit', t: 0.7, n: 18, kind: 'rune', shape: { ring: 24 }, hJ: [0, 6], up: [30, 60], drag: 0.8, size: [7, 3], life: [1, 1.6], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.8, fade: 'inout' },
    { at: 'hit', t: 0.7, n: 24, kind: 'star', shape: { disc: 22 }, hJ: [2, 10], up: [40, 90], size: [3.2, 0.6], life: [0.7, 1.2], ramp: 'magic', glow: 1.8 },
  ],
  /** A barrier's dome going out, by how worn it was (`domeWallFall`). */
  'dome-wall-fall-0': domeWallFall(0), 'dome-wall-fall-1': domeWallFall(1), 'dome-wall-fall-2': domeWallFall(2),
  /** A grey puff at the staff when a cast fizzles. */
  'fizzle-puff': [
    { at: 'hit', n: 7, kind: 'puff', shape: { sphere: 2 }, spread: 12, up: [6, 14], drag: 2, size: [3, 7], life: [0.45, 0.7], ramp: 'cloud', rampFrom: 1, a: 0.9 },
    { at: 'hit', n: 4, kind: 'spark', spread: 30, up: [5, 15], size: [1.5, 1], life: [0.15, 0.25], ramp: 'magic', rampFrom: 2, glow: 1 },
  ],
  'hit-spark-force': impact('wind', 'grain'),
  'hit-spark-fire': [...impact('fire', 'ember'), { at: 'hit', n: 3, kind: 'puff', spread: 10, up: [8, 16], size: [2, 5], life: [0.4, 0.6], ramp: 'smoke', a: 0.85 }],
  'hit-spark-water': [...impact('water', 'drop'), { at: 'hit', n: 1, kind: 'ring', ground: true, r: [2, 12], thick: [1.5, 0.5], life: [0.25, 0.25], ramp: 'water', rampFrom: 1, rampTo: 1 }],
  'hit-spark-earth': impact('green', 'leaf'),
  'hit-spark-wind': impact('wind', 'leaf'),
  /** A light tick: a small flash and a few sparks. */
  'hit-light': [
    { at: 'hit', n: 1, kind: 'star', size: [6, 2], sj: 0, life: [0.12, 0.12], ramp: 'wind', glow: 2 },
    { at: 'hit', n: 4, kind: 'spark', spread: 70, drag: 4, size: [1.5, 1], life: [0.1, 0.18], ramp: 'wind', glow: 1.6, stretch: 2 },
  ],
  /** A ring running out along the ground under a big hit, or where a tree's crown lands. */
  'hit-ring': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 34], thick: [2.5, 0.5], life: [0.3, 0.3], ramp: 'cloud', glow: 0.4 },
    { at: 'hit', n: 8, kind: 'puff', shape: { ring: 10 }, ground: true, off: [0, 0, 1], radial: [30, 50], drag: 3, size: [2, 5], life: [0.35, 0.5], ramp: 'sand', a: 0.8 },
  ],
  /** Dust where a monster has gone, a defense is lifted or spent, or a request is cleared. */
  'death-puff': [
    { at: 'hit', n: 1, kind: 'ember', off: [0, 0, 8], size: [9, 2], sj: 0, life: [0.12, 0.12], ramp: 'steam', glow: 1.2 },
    { at: 'hit', n: 12, kind: 'puff', shape: { disc: 6 }, off: [0, 0, 4], hJ: [0, 8], radial: [10, 24], up: [6, 16], drag: 2, size: [4, 7], life: [0.45, 0.75], ramp: 'cloud', a: 0.9 },
    { at: 'hit', n: 5, kind: 'star', shape: { disc: 8 }, off: [0, 0, 6], up: [14, 26], size: [3, 1], life: [0.35, 0.55], ramp: 'cloud', glow: 1 },
  ],
  /** Dust and gold stars when the bench is mended. */
  'mend-burst': [
    { at: 'hit', n: 14, kind: 'puff', shape: { box: [16, 4, 1] }, off: [0, 0, 6], radial: [15, 30], up: [4, 10], drag: 2, size: [4, 8], life: [0.55, 0.85], ramp: 'cloud', a: 0.9 },
    { at: 'hit', t: 0.08, n: 10, kind: 'star', shape: { box: [14, 4, 4] }, off: [0, 0, 16], up: [18, 32], drag: 1, size: [4, 1.5], life: [0.6, 0.9], ramp: 'gold', glow: 1.8 },
    { at: 'hit', n: 8, kind: 'grain', shape: { box: [14, 4, 4] }, off: [0, 0, 10], spread: 40, up: [20, 40], grav: 200, size: [1.5, 1.5], life: [0.4, 0.6], ramp: 'earth', rampFrom: 1, floor: 'bounce' },
  ],
  /** Hearts rising over his head after a healing potion. */
  'drink-heal': [
    { at: 'hit', n: 5, kind: 'heart', shape: { box: [8, 2, 3] }, up: [16, 26], drag: 0.6, size: [5, 3.5], sj: 0.15, life: [0.6, 0.9], ramp: 'love', rampTo: 1, glow: 1.2, spin: [4, 7] },
    { at: 'hit', n: 6, kind: 'star', shape: { box: [10, 2, 3] }, up: [10, 20], size: [2.5, 1], life: [0.3, 0.5], ramp: 'love', glow: 1.4 },
  ],
  /** Drops rising over his head after a mana potion. */
  'drink-mana': [
    { at: 'hit', n: 6, kind: 'ember', shape: { box: [8, 2, 3] }, up: [16, 26], drag: 0.6, size: [3.5, 2], sj: 0.2, life: [0.6, 0.9], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 1.4 },
    { at: 'hit', n: 6, kind: 'star', shape: { box: [10, 2, 3] }, up: [10, 20], size: [2.5, 1], life: [0.3, 0.5], ramp: 'magic', glow: 1.6 },
  ],
  /** Crumbs off a bite of food, at his mouth. */
  'eat-crumbs': [
    { at: 'hit', n: 7, kind: 'grain', shape: { sphere: 1.5 }, dir: [0, 1, 0], speed: [8, 16], spread: 22, up: [6, 18], grav: 220, size: [1.5, 1.5], sj: 0.3, life: [0.4, 0.6], ramp: 'earth', rampTo: 1, spin: [6, 10] },
  ],
  /** The ember trap going off: a flash, flames thrown up and embers scattering. */
  'trap-burst': [
    { at: 'hit', n: 1, kind: 'ember', off: [0, 0, 6], size: [18, 2], sj: 0, life: [0.16, 0.16], ramp: 'fire', glow: 2.4 },
    { at: 'hit', n: 1, kind: 'light', r: [24, 52], grow: 0.08, life: [0.55, 0.55], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.65, glow: 0.5 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 40], thick: [3, 0.5], life: [0.35, 0.35], ramp: 'fire', rampFrom: 2, rampTo: 1, glow: 0.8 },
    { at: 'hit', rate: 120, dur: 0.35, kind: 'ember', shape: { disc: 14 }, up: [50, 90], spread: 14, drag: 1.5, size: [6, 0.5], life: [0.35, 0.6], ramp: 'fire', glow: 1.9 },
    { at: 'hit', n: 26, kind: 'spark', shape: { disc: 8 }, spread: 140, up: [40, 90], grav: 260, size: [1.5, 1], life: [0.3, 0.55], ramp: 'fire', glow: 2.4, stretch: 2, floor: 'bounce' },
    { at: 'hit', t: 0.1, n: 10, kind: 'puff', shape: { disc: 10 }, radial: [10, 25], up: [18, 32], drag: 1.2, size: [4, 10], life: [0.7, 1], ramp: 'smoke', a: 0.85 },
  ],
  /** A frost ward's pulse running out along the ground (radius 88), frost glinting where it passes. */
  'ward-pulse': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 88], thick: [3, 1], life: [0.6, 0.6], ramp: 'magic', rampFrom: 1, rampTo: 2, glow: 1.4 },
    { at: 'hit', t: 0.1, n: 1, kind: 'ring', ground: true, r: [4, 70], thick: [1.5, 0.5], life: [0.55, 0.55], ramp: 'magic', rampTo: 3, glow: 1.6, dashed: true },
    { at: 'hit', n: 30, kind: 'star', shape: { ring: [10, 80] }, off: [0, 0, 2], up: [8, 18], size: [3, 1], life: [0.4, 0.8], ramp: 'magic', glow: 1.8 },
  ],
  /** A defense set down: a gold ring closing in and motes rising. */
  'ward-set': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [22, 8], thick: [1.5, 2.5], life: [0.4, 0.4], ramp: 'gold', rampFrom: 1, rampTo: 1, glow: 1.4, dashed: true },
    { at: 'hit', t: 0.2, n: 8, kind: 'star', shape: { ring: 9 }, up: [16, 30], size: [3, 1], life: [0.4, 0.6], ramp: 'gold', glow: 1.8 },
  ],
  /** A barrier's dome coming up at dusk: a ring runs in along the ground to its rune ring, runes and glints fly up. */
  'barrier-rise': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [DOME_R + 16, DOME_R], thick: [0.6, 2.6], life: [0.3, 0.3], ramp: 'magic', rampFrom: 2, rampTo: 0, glow: 1.6 },
    { at: 'hit', n: 8, kind: 'rune', shape: { ring: DOME_R - 2 }, hJ: [1, 4], up: [30, 52], drag: 1.5, size: [6, 3], sj: 0, life: [0.6, 0.9], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.8, fade: 'inout' },
    { at: 'hit', n: 16, kind: 'star', shape: { ring: DOME_R - 2 }, up: [26, 60], drag: 1.2, size: [3, 0.6], life: [0.45, 0.8], ramp: 'magic', glow: 1.9 },
  ],
  /** A barrier's dome broken through: shards of its skin thrown out and falling, and a flash at its middle. */
  'barrier-break': [
    { at: 'hit', n: 1, kind: 'star', off: [0, 0, 14], size: [26, 4], sj: 0, life: [0.16, 0.16], ramp: 'magic', glow: 2.2 },
    { at: 'hit', n: 18, kind: 'spark', shape: { sphere: DOME_R * 0.7 }, off: [0, 0, 10], radial: [40, 80], up: [20, 60], grav: 240, size: [4, 1.5], life: [0.5, 0.8], ramp: 'magic', rampFrom: 1, rampTo: 3, glow: 1.6, spin: [6, 12], floor: 'die' },
    { at: 'hit', n: 8, kind: 'rune', shape: { ring: DOME_R - 4 }, hJ: [2, 16], radial: [16, 30], up: [10, 24], size: [5.5, 2], sj: 0, life: [0.5, 0.8], ramp: 'magic', rampFrom: 0, rampTo: 3, glow: 1.6, fade: 'out' },
  ],
  /** Dark smoke where a monster walks in at a gate, or slips away at the end of the night. */
  'gate-smoke': [
    { at: 'hit', n: 14, kind: 'puff', shape: { disc: 8 }, off: [0, 0, 3], hJ: [0, 14], radial: [8, 18], up: [8, 18], drag: 1.6, size: [5, 9], life: [0.6, 0.95], ramp: 'crust', a: 0.95 },
    { at: 'hit', n: 6, kind: 'spark', shape: { disc: 8 }, off: [0, 0, 6], up: [20, 40], spread: 10, size: [1.5, 1], life: [0.3, 0.5], ramp: 'magic', rampFrom: 3, glow: 1 },
  ],
  /** Chips where a wind spell cuts into a tree, flying out the far side of the cut. */
  'wood-chips': [
    { at: 'hit', n: 10, kind: 'leaf', shape: { sphere: 2 }, dir: [1, 0, 0], speed: [40, 80], spread: 40, up: [10, 40], grav: 260, size: [2.5, 1.5], life: [0.4, 0.7], ramp: 'sand', spin: [10, 16], floor: 'bounce' },
    { at: 'hit', n: 5, kind: 'grain', dir: [1, 0, 0], speed: [30, 60], spread: 30, up: [10, 30], grav: 260, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'earth', rampFrom: 1 },
  ],
  /** The brambles on the forest's rune stone going up: a sheet of flame, embers, charred leaves and dark smoke. */
  'brambles-burn': [
    { at: 'hit', rate: 70, dur: 0.6, kind: 'flame', shape: { box: [14, 4, 8] }, up: [10, 22], spread: 4, size: [12, 2], sj: 0.25, life: [0.4, 0.65], ramp: 'fire', rampFrom: 2, rampTo: 1, glow: 1.4 },
    { at: 'hit', n: 22, kind: 'ember', shape: { box: [14, 4, 10] }, up: [30, 70], spread: 30, drag: 1.2, size: [2, 0.5], life: [0.6, 1.1], ramp: 'fire', glow: 2.2 },
    { at: 'hit', n: 14, kind: 'leaf', shape: { box: [14, 4, 12] }, up: [20, 50], spread: 50, grav: 60, drag: 1.4, swirl: [1, 3], size: [2.5, 2], life: [0.9, 1.4], ramp: 'smoke', spin: [5, 10] },
    { at: 'hit', t: 0.2, rate: 14, dur: 0.9, kind: 'puff', shape: { box: [12, 4, 14] }, dir: [1, 0, 0], speed: [3, 6], up: [12, 20], spread: 4, drag: 0.3, size: [5, 14], life: [1.2, 1.8], ramp: 'cloud', rampFrom: 1, a: 0.85 },
  ],
  /** Grit and a puff of dust where an earth spell chips a rock in the mine. */
  'rock-chip': [
    { at: 'hit', n: 9, kind: 'rock', shape: { sphere: 3 }, spread: 70, up: [25, 55], grav: 300, size: [2, 1.5], life: [0.4, 0.7], ramp: 'crust', floor: 'bounce', spin: [6, 12] },
    { at: 'hit', n: 5, kind: 'puff', shape: { sphere: 4 }, up: [6, 14], drag: 1.6, size: [3, 6], life: [0.4, 0.6], ramp: 'sand', a: 0.7 },
  ],
  /** A rock breaking apart: a ring of dust on the ground, stones thrown out and bouncing, and a cloud settling. */
  'rock-break': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 20], thick: [4, 1], life: [0.35, 0.35], ramp: 'sand', rampFrom: 1, rampTo: 0 },
    { at: 'hit', n: 16, kind: 'rock', shape: { box: [10, 6, 8] }, off: [0, 0, 6], spread: 80, up: [30, 70], grav: 320, size: [3, 2], life: [0.6, 0.9], ramp: 'crust', floor: 'bounce', spin: [4, 10] },
    { at: 'hit', n: 10, kind: 'puff', shape: { box: [12, 8, 4] }, up: [8, 18], drag: 1.5, size: [4, 9], life: [0.6, 0.9], ramp: 'sand', a: 0.85 },
  ],
  /** The way down opening: dust sucked down into the hole and a dark ring where the floor gave way. */
  'hole-open': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [22, 6], thick: [3, 1], life: [0.5, 0.5], ramp: 'crust', rampFrom: 1, rampTo: 0 },
    { at: 'hit', n: 14, kind: 'puff', shape: { ring: [10, 18] }, ground: true, off: [0, 0, 2], radial: [-14, -6], up: [2, 6], drag: 1.2, size: [3, 7], life: [0.5, 0.8], ramp: 'sand', a: 0.8 },
    { at: 'hit', n: 8, kind: 'grain', shape: { disc: 10 }, off: [0, 0, 6], up: [10, 20], grav: 260, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'crust', floor: 'bounce' },
  ],
  /** Leaves shaken out of a tree, or thrown up where its crown lands. */
  'leaf-burst': [
    { at: 'hit', n: 16, kind: 'leaf', shape: { sphere: 12 }, spread: 30, up: [5, 20], grav: 40, drag: 1.6, swirl: [1.5, 3], size: [3, 2.5], life: [0.9, 1.4], ramp: 'leaf', spin: [4, 9] },
  ],
  /** A glint where a hit bounces off a shell. */
  'shell-clink': [
    { at: 'hit', n: 1, kind: 'star', size: [9, 2], sj: 0, life: [0.22, 0.22], ramp: 'steam', glow: 2 },
    { at: 'hit', n: 4, kind: 'star', spread: 40, up: [10, 20], size: [3, 1], life: [0.2, 0.3], ramp: 'cloud', glow: 1.4 },
  ],
  /** A hit of the element a monster is weak to: a gold flash, a ring of gold stars thrown wide and a ring running out under it. */
  'weak-burst': [
    { at: 'hit', n: 1, kind: 'star', size: [20, 3], sj: 0, life: [0.2, 0.2], ramp: 'gold', glow: 2.6 },
    { at: 'hit', n: 10, kind: 'star', spread: 120, spreadH: 0.9, drag: 3.5, size: [4.5, 1], life: [0.3, 0.5], ramp: 'gold', rampTo: 1, glow: 2.2 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 26], thick: [2.5, 0.5], life: [0.28, 0.28], ramp: 'gold', rampFrom: 1, rampTo: 2, glow: 1.2 },
  ],
  /** A hit of an element a monster resists: it turns the blow aside in a small grey puff, a few dull chips dropping off. */
  'resist-clink': [
    { at: 'hit', n: 1, kind: 'ember', size: [7, 1], sj: 0, life: [0.12, 0.12], ramp: 'smoke', glow: 0.2 },
    { at: 'hit', n: 4, kind: 'puff', spread: 14, up: [4, 10], drag: 2.5, size: [2.5, 5], life: [0.3, 0.45], ramp: 'smoke', a: 0.8 },
    { at: 'hit', n: 4, kind: 'grain', shape: { sphere: 2 }, spread: 40, up: [10, 25], grav: 240, size: [1.5, 1], life: [0.25, 0.4], ramp: 'crust', floor: 'bounce' },
  ],
  /** A Balm Toad's croak mending the monsters round it: a green ring running out to its reach (radius 90), motes rising where it passes. */
  'mend-pulse': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 90], thick: [3, 1], life: [0.55, 0.55], ramp: 'heal', rampFrom: 1, rampTo: 2, glow: 1.3 },
    { at: 'hit', n: 24, kind: 'star', shape: { ring: [10, 84] }, off: [0, 0, 2], up: [10, 22], size: [3, 1], life: [0.45, 0.8], ramp: 'heal', glow: 1.6 },
  ],
  /** A monster a croak has mended: green motes rising off it. */
  'mend-motes': [
    { at: 'hit', n: 6, kind: 'star', shape: { box: [8, 2, 3] }, up: [14, 24], drag: 0.6, size: [3.5, 1.5], life: [0.5, 0.8], ramp: 'heal', glow: 1.6 },
  ],
  /** The Briar Mother's call: her howl running out as two rings, leaves torn loose and whirling up. */
  'boss-call': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [10, 120], thick: [4, 1], life: [0.7, 0.7], ramp: 'leaf', glow: 0.8 },
    { at: 'hit', t: 0.15, n: 1, kind: 'ring', ground: true, r: [8, 90], thick: [2, 0.5], life: [0.6, 0.6], ramp: 'green', rampFrom: 1, rampTo: 3, glow: 1, dashed: true },
    { at: 'hit', n: 22, kind: 'leaf', shape: { sphere: 16 }, off: [0, 0, 40], spread: 60, up: [20, 50], grav: 50, drag: 1.4, swirl: [2, 4], size: [3.5, 2.5], life: [0.9, 1.5], ramp: 'leaf', spin: [4, 9] },
  ],
  /** Where a called Bramble Imp bursts out of the ground: earth and leaves thrown up. */
  'call-rise': [
    { at: 'hit', n: 10, kind: 'grain', shape: { disc: 6 }, spread: 50, up: [30, 60], grav: 240, size: [2, 1.5], life: [0.4, 0.6], ramp: 'earth', rampFrom: 1, floor: 'bounce' },
    { at: 'hit', n: 8, kind: 'leaf', shape: { disc: 6 }, spread: 30, up: [20, 40], grav: 60, drag: 1.5, swirl: [1.5, 3], size: [3, 2.5], life: [0.7, 1.1], ramp: 'leaf', spin: [4, 9] },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [3, 18], thick: [2, 0.5], life: [0.3, 0.3], ramp: 'sand', a: 0.9 },
  ],
  /** A boss's slam or stomp landing: a wide ring of dust running out (radius 50), stones thrown up and the ground cracked bright for a moment. */
  'boss-slam': [
    { at: 'hit', n: 1, kind: 'ember', off: [0, 0, 4], size: [26, 3], sj: 0, life: [0.14, 0.14], ramp: 'steam', glow: 1.6 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [8, 52], thick: [4, 1], life: [0.38, 0.38], ramp: 'cloud', glow: 0.5 },
    { at: 'hit', n: 18, kind: 'puff', shape: { ring: [14, 40] }, ground: true, off: [0, 0, 1], radial: [30, 60], drag: 3, size: [4, 9], life: [0.45, 0.7], ramp: 'sand', a: 0.85 },
    { at: 'hit', n: 14, kind: 'grain', shape: { disc: 30 }, spread: 50, up: [50, 110], grav: 280, size: [2.5, 1.5], life: [0.5, 0.8], ramp: 'crust', spin: [6, 12], floor: 'bounce' },
  ],
  /** A boss's boulder breaking where it lands: chunks of rock and a puff of dust, embers from its seams. */
  'boulder-break': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 32], thick: [3, 0.5], life: [0.3, 0.3], ramp: 'cloud', glow: 0.4 },
    { at: 'hit', n: 12, kind: 'grain', shape: { sphere: 5 }, spread: 80, up: [40, 90], grav: 280, size: [3.5, 2], life: [0.45, 0.75], ramp: 'crust', spin: [6, 12], floor: 'bounce' },
    { at: 'hit', n: 8, kind: 'puff', shape: { disc: 10 }, radial: [15, 30], up: [6, 14], drag: 2.5, size: [4, 8], life: [0.4, 0.65], ramp: 'sand', a: 0.85 },
    { at: 'hit', n: 8, kind: 'spark', spread: 110, up: [30, 60], grav: 240, size: [1.5, 1], life: [0.25, 0.45], ramp: 'magma', glow: 2.2, stretch: 2, floor: 'die' },
  ],
  /** A boss walking in at a gate: a dark ring rolling out along the ground and dust thrown up behind it. */
  'boss-arrive': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [10, 110], thick: [5, 1], life: [0.8, 0.8], ramp: 'smoke', a: 0.85 },
    { at: 'hit', n: 20, kind: 'puff', shape: { ring: [12, 40] }, ground: true, off: [0, 0, 2], radial: [20, 45], up: [6, 16], drag: 2, size: [5, 11], life: [0.7, 1.1], ramp: 'cloud', rampFrom: 1, a: 0.85 },
  ],
  /** A boss falling: a great burst of gold stars over where it stood, rings running out. */
  'boss-fall': [
    { at: 'hit', n: 1, kind: 'star', off: [0, 0, 30], size: [40, 4], sj: 0, life: [0.3, 0.3], ramp: 'gold', glow: 2.6 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [10, 130], thick: [5, 1], life: [0.8, 0.8], ramp: 'gold', rampFrom: 1, rampTo: 2, glow: 1.2 },
    { at: 'hit', t: 0.2, n: 1, kind: 'ring', ground: true, r: [8, 90], thick: [3, 0.5], life: [0.7, 0.7], ramp: 'gold', rampTo: 1, glow: 1.4, dashed: true },
    { at: 'hit', rate: 60, dur: 0.6, kind: 'star', shape: { disc: 26 }, off: [0, 0, 20], spread: 60, up: [40, 90], drag: 1, size: [5, 1.5], life: [0.6, 1], ramp: 'gold', glow: 2 },
  ],
  /** A frost ward's ground churned to mud by earth (defense/moat.ts): a brown ring welling out to the moat's edge, mud flung up and splashing down. */
  'moat-churn': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [30, 56], thick: [10, 3], life: [0.45, 0.45], ramp: 'earth', rampFrom: 2, rampTo: 0 },
    { at: 'hit', n: 26, kind: 'ember', shape: { ring: [34, 54] }, up: [25, 55], spread: 25, grav: 300, size: [3.5, 2], life: [0.5, 0.8], ramp: 'earth', rampFrom: 2, floor: 'splash' },
    { at: 'hit', n: 16, kind: 'drop', shape: { ring: [34, 54] }, up: [20, 45], spread: 30, grav: 280, size: [2.5, 2.5], life: [0.4, 0.6], ramp: 'water', rampFrom: 1, glow: 0.4, stretch: 1.2, floor: 'splash' },
    { at: 'hit', t: 0.15, n: 12, kind: 'grain', shape: { ring: [34, 54] }, up: [15, 30], grav: 300, size: [2, 1.5], life: [0.35, 0.55], ramp: 'earth', rampFrom: 1, spin: [4, 8], floor: 'bounce' },
  ],
  /** The moat drying out: pale dust puffing off its ring and flakes of dried mud. */
  'moat-dry': [
    { at: 'hit', n: 22, kind: 'puff', shape: { ring: [34, 54] }, ground: true, off: [0, 0, 2], up: [4, 10], spread: 10, drag: 2, size: [3, 8], life: [0.5, 0.8], ramp: 'sand', a: 0.75 },
    { at: 'hit', n: 14, kind: 'grain', shape: { ring: [34, 54] }, up: [10, 22], grav: 260, size: [2, 1.5], life: [0.35, 0.5], ramp: 'crust', spin: [4, 8], floor: 'bounce' },
  ],
  /** An Earth wall setting as a sandbank against the tide (tide.ts): wet sand slapped down round the pillar and a splash off its sea side. */
  'bank-set': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 16], thick: [5, 2], life: [0.35, 0.35], ramp: 'sand', rampFrom: 1, rampTo: 0 },
    { at: 'hit', n: 14, kind: 'ember', shape: { disc: 8 }, up: [20, 40], spread: 25, grav: 300, size: [3, 2], life: [0.4, 0.6], ramp: 'sand', floor: 'bounce' },
    { at: 'hit', n: 10, kind: 'drop', shape: { disc: 6 }, off: [0, 6, 2], up: [25, 45], spread: 30, grav: 300, size: [2, 2], life: [0.4, 0.6], ramp: 'water', rampFrom: 1, glow: 0.4, stretch: 1.2, floor: 'splash' },
  ],
  // lasting states (states.ts): one burst for each reaction a spell makes with a state, and for two states ending
  /** Wet: water soaking in, a splash ring at the feet and drops thrown off. */
  'state-soak': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [3, 13], thick: [1.5, 0.5], life: [0.3, 0.3], ramp: 'water', rampFrom: 1, rampTo: 1 },
    { at: 'hit', n: 9, kind: 'drop', shape: { box: [6, 2, 0] }, hJ: [6, 18], spread: 40, up: [10, 30], grav: 260, size: [2.5, 2.5], life: [0.4, 0.6], ramp: 'water', rampFrom: 1, glow: 0.5, stretch: 1.2, floor: 'splash' },
  ],
  /** Steam: fire on something wet, a big white cloud bursting off it and a scalding ring along the ground. */
  'react-steam': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 24], thick: [3, 0.5], life: [0.35, 0.35], ramp: 'steam', glow: 0.6 },
    { at: 'hit', n: 18, kind: 'puff', shape: { sphere: 6 }, off: [0, 0, 8], radial: [20, 45], up: [10, 30], drag: 2.2, size: [5, 12], life: [0.6, 1], ramp: 'steam', a: 0.9 },
    { at: 'hit', t: 0.1, rate: 20, dur: 0.5, kind: 'puff', shape: { disc: 6 }, off: [0, 0, 12], up: [18, 30], spread: 4, drag: 0.4, size: [4, 14], life: [0.9, 1.4], ramp: 'steam', a: 0.75 },
  ],
  /** Doused: water on a fire, a hiss of steam and smoke, and the last drops. */
  'react-douse': [
    { at: 'hit', n: 10, kind: 'puff', shape: { disc: 5 }, off: [0, 0, 8], up: [14, 26], spread: 8, drag: 1, size: [3, 9], life: [0.6, 0.9], ramp: 'steam', a: 0.85 },
    { at: 'hit', n: 5, kind: 'puff', shape: { disc: 4 }, off: [0, 0, 10], up: [10, 18], spread: 6, drag: 0.6, size: [3, 8], life: [0.8, 1.2], ramp: 'smoke', a: 0.7 },
    { at: 'hit', n: 6, kind: 'drop', shape: { box: [6, 2, 0] }, hJ: [8, 16], grav: 260, size: [2.5, 2.5], life: [0.4, 0.5], ramp: 'water', rampFrom: 1, glow: 0.5, floor: 'splash' },
  ],
  /** Smothered: earth thrown over a fire, clods falling and a puff of dark smoke squeezed out. */
  'react-smother': [
    { at: 'hit', n: 12, kind: 'grain', shape: { sphere: 6 }, off: [0, 0, 16], spread: 30, up: [-10, 10], grav: 300, size: [2.5, 1.5], life: [0.4, 0.6], ramp: 'earth', rampFrom: 1, spin: [4, 8], floor: 'bounce' },
    { at: 'hit', t: 0.12, n: 8, kind: 'puff', shape: { ring: 6 }, ground: true, off: [0, 0, 2], radial: [18, 32], up: [4, 10], drag: 2.5, size: [3, 8], life: [0.5, 0.8], ramp: 'smoke', a: 0.85 },
  ],
  /** Fanned: wind on a fire, flames flaring out sideways and sparks blown far. */
  'react-fan': [
    { at: 'hit', n: 14, kind: 'flame', shape: { disc: 4 }, off: [0, 0, 6], radial: [40, 70], up: [6, 14], drag: 2.5, size: [9, 2], sj: 0.25, life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.6 },
    { at: 'hit', n: 16, kind: 'spark', shape: { disc: 4 }, off: [0, 0, 8], radial: [60, 110], up: [10, 30], drag: 1.5, size: [2, 1], life: [0.4, 0.7], ramp: 'fire', glow: 2.2, stretch: 2 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [6, 40], thick: [2, 0.5], life: [0.3, 0.3], ramp: 'fire', rampFrom: 2, glow: 1 },
  ],
  /** Muddied: earth on something wet, a brown splat ring and blobs of mud flung off. */
  'react-mud': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 15], thick: [3, 1], life: [0.35, 0.35], ramp: 'earth', rampFrom: 2, rampTo: 1 },
    { at: 'hit', n: 10, kind: 'ember', shape: { sphere: 5 }, off: [0, 0, 8], spread: 60, up: [10, 30], grav: 280, size: [3, 2], life: [0.4, 0.6], ramp: 'earth', rampFrom: 2, floor: 'splash' },
  ],
  /** Baked: fire on mud, a flash of heat and the clay setting hard in a dark crust. */
  'react-bake': [
    { at: 'hit', n: 1, kind: 'ember', off: [0, 0, 10], size: [14, 2], sj: 0, life: [0.18, 0.18], ramp: 'fire', rampTo: 2, glow: 2.2 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [14, 8], thick: [1, 3], life: [0.4, 0.4], ramp: 'crust', glow: 0.2 },
    { at: 'hit', n: 10, kind: 'spark', shape: { sphere: 7 }, off: [0, 0, 10], spread: 80, drag: 3, size: [2, 1], life: [0.2, 0.35], ramp: 'fire', glow: 2, stretch: 2 },
    { at: 'hit', t: 0.1, n: 6, kind: 'puff', shape: { disc: 4 }, off: [0, 0, 14], up: [10, 18], spread: 4, size: [3, 8], life: [0.6, 0.9], ramp: 'smoke', a: 0.7 },
  ],
  /** Dried: wind on something wet or muddy, a gust of puffs and the last drops blown off. */
  'react-dry': [
    { at: 'hit', n: 10, kind: 'puff', shape: { ring: 6 }, off: [0, 0, 8], radial: [30, 50], up: [2, 8], drag: 3, size: [3, 7], life: [0.35, 0.55], ramp: 'wind', a: 0.85 },
    { at: 'hit', n: 8, kind: 'drop', shape: { sphere: 5 }, off: [0, 0, 10], radial: [50, 80], up: [5, 15], grav: 200, size: [2, 2], life: [0.3, 0.5], ramp: 'water', rampFrom: 1, glow: 0.4, stretch: 1.5 },
  ],
  /** Washed: water on mud, a bright splash and brown bits rinsed away. */
  'react-wash': [
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 18], thick: [2, 0.5], life: [0.3, 0.3], ramp: 'water', rampFrom: 1, rampTo: 1 },
    { at: 'hit', n: 12, kind: 'drop', shape: { sphere: 6 }, off: [0, 0, 10], spread: 70, up: [20, 40], grav: 260, size: [2.5, 2.5], life: [0.4, 0.6], ramp: 'water', glow: 0.5, stretch: 1.2, floor: 'splash' },
    { at: 'hit', n: 6, kind: 'ember', shape: { sphere: 5 }, off: [0, 0, 6], spread: 50, up: [5, 15], grav: 260, size: [2, 1.5], life: [0.35, 0.5], ramp: 'earth', rampFrom: 1, floor: 'splash' },
  ],
  /** Caught: something catching fire, a whoosh of flame up its body. */
  'react-catch': [
    { at: 'hit', rate: 60, dur: 0.3, kind: 'flame', shape: { box: [5, 2, 8] }, up: [14, 26], spread: 4, size: [10, 2], sj: 0.25, life: [0.3, 0.5], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.6 },
    { at: 'hit', n: 10, kind: 'spark', shape: { disc: 4 }, off: [0, 0, 8], up: [30, 60], spread: 25, size: [2, 1], life: [0.35, 0.6], ramp: 'fire', glow: 2.2 },
  ],
  /** A Lantern Shade soaked: its lantern snuffed, a curl of steam and blue sparks falling off it. */
  'lantern-out': [
    { at: 'hit', n: 6, kind: 'puff', shape: { disc: 3 }, off: [8, 0, 10], up: [10, 18], spread: 4, drag: 0.6, size: [2, 7], life: [0.6, 0.9], ramp: 'steam', a: 0.8 },
    { at: 'hit', n: 8, kind: 'spark', shape: { disc: 3 }, off: [8, 0, 10], spread: 30, up: [-5, 10], grav: 120, size: [1.5, 1], life: [0.25, 0.45], ramp: 'magic', glow: 1.8 },
  ],
  /** A Lantern Shade dry again: its lantern catches in a puff of blue flame. */
  'lantern-relit': [
    { at: 'hit', n: 1, kind: 'ember', off: [8, 0, 10], size: [10, 2], sj: 0, life: [0.2, 0.2], ramp: 'magic', rampTo: 2, glow: 2.4 },
    { at: 'hit', rate: 40, dur: 0.25, kind: 'flame', shape: { disc: 2 }, off: [8, 0, 10], up: [10, 18], size: [6, 1], sj: 0.2, life: [0.25, 0.4], ramp: 'magic', rampTo: 1, glow: 1.8 },
  ],
  /** Earth on a watered plot: the crop comes on a day, leaves bursting up and green glints. */
  'crop-grow': [
    { at: 'hit', n: 10, kind: 'leaf', shape: { disc: 6 }, up: [20, 40], spread: 20, grav: 50, drag: 1.4, swirl: [1, 2.5], size: [2.5, 2], life: [0.7, 1.1], ramp: 'leaf', spin: [4, 8] },
    { at: 'hit', n: 8, kind: 'star', shape: { disc: 8 }, hJ: [2, 14], up: [6, 14], size: [3, 1], life: [0.4, 0.7], ramp: 'heal', glow: 1.6 },
    { at: 'hit', n: 1, kind: 'ring', ground: true, r: [4, 14], thick: [2, 0.5], life: [0.35, 0.35], ramp: 'green', rampFrom: 1, rampTo: 1 },
  ],
  /** Burning wore off: a last curl of dark smoke. */
  'burn-out': [
    { at: 'hit', n: 6, kind: 'puff', shape: { disc: 4 }, off: [0, 0, 12], dir: [1, 0, 0], speed: [3, 6], up: [10, 16], spread: 3, drag: 0.4, size: [3, 9], life: [0.9, 1.3], ramp: 'smoke', a: 0.8 },
    { at: 'hit', n: 3, kind: 'spark', shape: { disc: 3 }, off: [0, 0, 10], up: [15, 30], spread: 8, size: [1.5, 1], life: [0.3, 0.5], ramp: 'fire', rampFrom: 2, glow: 1.6 },
  ],
  /** Baked wore off: the crust cracking apart in dark shards and dust. */
  'bake-break': [
    { at: 'hit', n: 14, kind: 'grain', shape: { sphere: 7 }, off: [0, 0, 10], radial: [20, 45], up: [20, 40], grav: 300, size: [3, 2], life: [0.45, 0.7], ramp: 'crust', spin: [6, 12], floor: 'bounce' },
    { at: 'hit', n: 8, kind: 'puff', shape: { ring: 6 }, ground: true, off: [0, 0, 2], radial: [15, 25], up: [3, 8], drag: 2.5, size: [3, 6], life: [0.4, 0.6], ramp: 'sand', a: 0.8 },
  ],
} as const satisfies Record<string, readonly Emitter[]>;

const STEADY_ROWS = {
  'old-magic': OLD_MAGIC,
  /** The last mage's ball of fire, hanging in the air where she threw it. */
  'old-fire': [
    { at: 'hit', n: 1, follow: true, kind: 'core', size: [15, 15], sj: 0, life: [1e6, 1e6], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 2, fade: 'none' },
    { at: 'hit', rate: 44, dur: HELD, kind: 'flame', shape: { sphere: 6 }, up: [18, 34], spread: 6, size: [12, 2], sj: 0.25, life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.7 },
    { at: 'hit', rate: 6, dur: HELD, kind: 'spark', shape: { sphere: 4 }, up: [20, 40], spread: 14, size: [2, 1], life: [0.4, 0.7], ramp: 'fire', glow: 2.2 },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [40, 40], life: [1e6, 1e6], ramp: 'fire', rampFrom: 2, rampTo: 2, a: 0.6, glow: 0.6, fade: 'none' },
  ],
  /** What her seal in the mine is fading over: a dark crack with a dull red heat in it, breathing out smoke and grit. */
  'seal-crack': [
    { at: 'hit', n: 1, follow: true, kind: 'disc', ground: true, r: [10, 11], life: [1e6, 1e6], ramp: 'crust', rampFrom: 2, rampTo: 0, a: 1, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [48, 48], life: [1e6, 1e6], ramp: 'magma', rampFrom: 2, rampTo: 2, a: 0.95, glow: 1.1, fade: 'none' },
    { at: 'hit', rate: 3, dur: HELD, kind: 'puff', shape: { disc: 6 }, up: [16, 28], spread: 4, size: [3, 8], life: [0.9, 1.4], ramp: 'smoke', a: 0.85 },
    { at: 'hit', rate: 14, dur: HELD, kind: 'spark', shape: { disc: 7 }, up: [20, 46], spread: 10, grav: 50, size: [2, 1], life: [0.5, 0.8], ramp: 'magma', rampFrom: 1, glow: 1.8 },
  ],
  /** Her seal mended: a dome of magic lying low over the crack, its ring of runes turning. */
  'seal-held': [
    { at: 'hit', n: 1, follow: true, kind: 'disc', ground: true, r: [10, 11], life: [1e6, 1e6], ramp: 'crust', rampFrom: 2, rampTo: 0, a: 1, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'dome', ground: true, r: [4, 20], grow: 0.5, life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.24, glow: 1.2, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [4, 20], grow: 0.5, thick: [2.2, 2.2], life: [1e6, 1e6], ramp: 'magic', rampFrom: 1, rampTo: 1, glow: 1.6, dashed: true, spin: [0.4, 0.4], fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'light', r: [36, 36], life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 2, a: 0.55, glow: 0.7, fade: 'none' },
    { at: 'hit', rate: 2, dur: HELD, kind: 'rune', shape: { ring: 18 }, hJ: [2, 6], up: [6, 10], size: [5, 2.5], sj: 0, life: [1.2, 1.8], ramp: 'magic', rampFrom: 0, rampTo: 2, glow: 1.6, fade: 'inout' },
  ],
  /** A raised barrier's dome, by how worn it is (`domeWall`), and one asleep in the ground. */
  'dome-wall-0': domeWall(0), 'dome-wall-1': domeWall(1), 'dome-wall-2': domeWall(2), 'dome-asleep': domeAsleep,
  /** The fire in the tower room's fireplace. */
  'hearth-fire': fire(1.2),
  /** Maren's hearth in town, lit. */
  campfire: fire(1.2),
  /** Isolde's forge, hot: a bigger fire, and sparks off its chimney (`chimney-sparks`). */
  'forge-fire': fire(1.3),
  /** Isolde's forge, banked: a few low flames on the coals. */
  'forge-embers': [
    { at: 'hit', rate: 14, dur: HELD, kind: 'flame', shape: { box: [9, 1, 0] }, up: [4, 8], size: [7, 1], sj: 0.25, life: [0.3, 0.5], ramp: 'fire', rampFrom: 2, rampTo: 1, glow: 1.4 },
    { at: 'hit', rate: 2, dur: HELD, kind: 'spark', shape: { disc: 6 }, up: [15, 30], spread: 6, size: [1.5, 1], life: [0.3, 0.5], ramp: 'fire', rampFrom: 1, glow: 1.8 },
  ],
  /** Sparks flying off the hot forge's chimney. */
  'chimney-sparks': [
    { at: 'hit', rate: 5, dur: HELD, kind: 'spark', shape: { disc: 5 }, up: [25, 45], spread: 10, grav: 20, size: [2.5, 1], life: [0.5, 0.8], ramp: 'fire', glow: 2.2 },
    ...smoke(2, 12, 5),
  ],
  /** The small fire under the stew pot. */
  'pot-fire': fire(0.55),
  /** Smoke off the pot's chimney on the tower. */
  'chimney-smoke': smoke(2.5, 16, 3),
  /** Wet washing dripping onto the ground. */
  drips: [
    { at: 'hit', rate: 4, dur: HELD, kind: 'drop', shape: { box: [20, 2, 0] }, grav: 260, size: [3.5, 3.5], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.2, floor: 'splash' },
  ],
  /** Thin smoke off burnt cabbages. */
  smoulder: smoke(3, 10, 18, true),
  /** Green bubbles and steam over the cauldron while a brew is on. */
  'brew-bubbles': [
    { at: 'hit', rate: 9, dur: HELD, kind: 'ember', shape: { disc: 4 }, up: [12, 20], spread: 3, size: [4, 2], life: [0.5, 0.8], ramp: 'green', rampFrom: 1, rampTo: 2, glow: 0.8 },
    { at: 'hit', rate: 2.5, dur: HELD, kind: 'puff', shape: { disc: 3 }, off: [0, 0, 2], up: [10, 16], spread: 2, size: [2, 6], life: [0.9, 1.3], ramp: 'steam', a: 0.6 },
  ],
  /** A gold glint over the cauldron once the potion is ready. */
  'brew-ready': [
    { at: 'hit', rate: 6, dur: HELD, kind: 'star', shape: { disc: 7 }, off: [0, 0, 4], hJ: [0, 6], up: [5, 12], size: [4, 1], life: [0.5, 0.8], ramp: 'gold', glow: 1.8 },
  ],
  // lasting states (states.ts), held on whoever has one for as long as it lasts
  /** Wet: a puddle at the feet, drops running off the body and dripping into it, a glint of water now and then. */
  'state-wet': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [11, 11], thick: [2, 2], life: [1e6, 1e6], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 0.6, fade: 'none' },
    { at: 'hit', rate: 12, dur: HELD, kind: 'drop', shape: { box: [8, 2, 0] }, hJ: [4, 20], grav: 240, size: [3, 3], life: [0.6, 0.6], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.3, floor: 'splash' },
    { at: 'hit', rate: 3, dur: HELD, kind: 'star', shape: { disc: 7 }, hJ: [6, 22], size: [3, 1], life: [0.3, 0.5], ramp: 'water', glow: 1.4 },
  ],
  /** Burning: small flames licking up the body, sparks and a thread of smoke. */
  'state-burning': [
    { at: 'hit', rate: 20, dur: HELD, kind: 'flame', shape: { box: [6, 1.5, 8] }, off: [0, 0, 4], up: [8, 14], spread: 2, size: [9, 2], sj: 0.25, life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.5 },
    { at: 'hit', rate: 4, dur: HELD, kind: 'spark', shape: { disc: 5 }, off: [0, 0, 14], up: [25, 45], spread: 10, size: [1.5, 1], life: [0.4, 0.6], ramp: 'fire', glow: 2 },
    { at: 'hit', rate: 2, dur: HELD, kind: 'puff', shape: { disc: 3 }, off: [0, 0, 22], dir: [1, 0, 0], speed: [2, 4], up: [10, 14], spread: 2, drag: 0.3, size: [2, 7], life: [0.9, 1.3], ramp: 'smoke', a: 0.6 },
  ],
  /**
   * A prop on fire (a hay bale, a bramble patch: states.ts): a wider blaze over its top, held `h` up at its height,
   * thick with sparks and a column of smoke, so the flames show above the thing that burns.
   */
  'prop-burning': [
    { at: 'hit', rate: 38, dur: HELD, kind: 'flame', shape: { box: [13, 5, 6] }, off: [0, 0, 2], up: [10, 18], spread: 3, size: [12, 2.5], sj: 0.3, life: [0.4, 0.65], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.6 },
    { at: 'hit', rate: 9, dur: HELD, kind: 'spark', shape: { disc: 9 }, off: [0, 0, 14], up: [30, 55], spread: 14, size: [1.5, 1], life: [0.45, 0.7], ramp: 'fire', glow: 2 },
    { at: 'hit', rate: 4, dur: HELD, kind: 'puff', shape: { disc: 5 }, off: [0, 0, 26], dir: [1, 0, 0], speed: [3, 6], up: [12, 18], spread: 3, drag: 0.3, size: [3, 10], life: [1.1, 1.6], ramp: 'smoke', a: 0.6 },
  ],
  /** An Earth wall's pillar set as a sandbank (tide.ts): a low mound of wet sand round its foot and the sea lapping at it. */
  'sandbank': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [10, 10], thick: [6, 6], life: [1e6, 1e6], ramp: 'sand', rampFrom: 1, rampTo: 1, fade: 'none' },
    { at: 'hit', rate: 0.9, dur: HELD, kind: 'ring', ground: true, r: [12, 18], thick: [1.5, 0.5], life: [1.1, 1.1], ramp: 'water', rampFrom: 1, rampTo: 1, glow: 0.3 },
    { at: 'hit', rate: 2, dur: HELD, kind: 'grain', shape: { disc: 6 }, off: [0, 0, 6], grav: 160, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'sand' },
  ],
  /** Muddy: a ring of mud at the feet, clumps of it stuck on the body, blobs dropping off. */
  'state-muddy': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [12, 12], thick: [4, 4], life: [1e6, 1e6], ramp: 'earth', rampFrom: 2, rampTo: 1, fade: 'none' },
    { at: 'hit', rate: 14, dur: HELD, kind: 'ember', shape: { box: [9, 2, 0] }, hJ: [3, 18], size: [3.5, 3], life: [0.7, 0.9], ramp: 'earth', rampFrom: 2 },
    { at: 'hit', rate: 5, dur: HELD, kind: 'ember', shape: { box: [8, 2, 0] }, hJ: [4, 14], grav: 200, size: [3, 2], life: [0.5, 0.5], ramp: 'earth', rampFrom: 2, floor: 'splash' },
  ],
  /** Baked: set hard in a shell of pale fired clay, a dark crust ring at the feet and flakes crumbling off. */
  'state-baked': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [13, 13], thick: [3, 3], life: [1e6, 1e6], ramp: 'crust', rampFrom: 0, rampTo: 0, fade: 'none' },
    { at: 'hit', rate: 22, dur: HELD, kind: 'ember', shape: { box: [10, 2, 0] }, hJ: [2, 22], size: [4, 3.5], life: [0.6, 0.8], ramp: 'sand', rampFrom: 0, rampTo: 1 },
    { at: 'hit', rate: 3, dur: HELD, kind: 'grain', shape: { box: [9, 2, 0] }, hJ: [4, 18], grav: 220, size: [2, 1.5], life: [0.4, 0.6], ramp: 'crust', spin: [3, 6], floor: 'bounce' },
  ],
  /** A frost ward's mud moat (defense/moat.ts): a band of wet mud round the ward out to where it takes hold, bubbling and glinting. */
  'moat-mud': [
    { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [44, 44], thick: [22, 22], life: [1e6, 1e6], ramp: 'earth', rampFrom: 3, rampTo: 0, a: 0.8, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ring', ground: true, r: [56, 56], thick: [3, 3], life: [1e6, 1e6], ramp: 'crust', rampFrom: 1, rampTo: 0, fade: 'none' },
    { at: 'hit', rate: 12, dur: HELD, kind: 'ember', shape: { ring: [36, 52] }, ground: true, off: [0, 0, 1], up: [2, 6], size: [3, 1], life: [0.4, 0.7], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.2 },
    { at: 'hit', rate: 3, dur: HELD, kind: 'star', shape: { ring: [36, 52] }, ground: true, off: [0, 0, 1], size: [2.5, 1], life: [0.3, 0.5], ramp: 'water', glow: 1.2 },
  ],
  /** Frost clinging to a monster a ward has slowed: a ring of frost at its feet, glints rising off it. */
  slowed: [
    { at: 'hit', n: 1, follow: true, kind: 'ring', r: [9, 9], thick: [1.5, 1.5], life: [1e6, 1e6], ramp: 'magic', rampFrom: 2, rampTo: 1, glow: 1.2, dashed: true, spin: [1, 1], fade: 'none' },
    { at: 'hit', rate: 7, dur: HELD, kind: 'star', shape: { disc: 7 }, hJ: [2, 22], up: [4, 10], size: [3, 1], life: [0.4, 0.7], ramp: 'magic', glow: 1.6 },
  ],
  /** The Capling's glob in flight: a ball of green goo, dripping as it goes. */
  spore: [
    { at: 'hit', n: 1, follow: true, kind: 'ember', size: [5.5, 5.5], sj: 0, life: [1e6, 1e6], ramp: 'green', rampFrom: 2, rampTo: 1, glow: 0.3, fade: 'none' },
    { at: 'hit', rate: 18, dur: HELD, kind: 'ember', shape: { sphere: 2 }, spread: 6, grav: 120, size: [2, 0.5], life: [0.25, 0.4], ramp: 'green', rampFrom: 2, glow: 0.3 },
  ],
  /** A boss's boulder in flight: a big dark rock with fire in its seams, shedding grit and embers. */
  boulder: [
    { at: 'hit', n: 1, follow: true, kind: 'ember', size: [15, 15], sj: 0, life: [1e6, 1e6], ramp: 'crust', rampFrom: 0, rampTo: 1, fade: 'none' },
    { at: 'hit', n: 1, follow: true, kind: 'ember', off: [-2, 0, 2], size: [6, 6], sj: 0, life: [1e6, 1e6], ramp: 'magma', rampFrom: 1, rampTo: 2, glow: 1.2, fade: 'none' },
    { at: 'hit', rate: 22, dur: HELD, kind: 'grain', shape: { sphere: 5 }, spread: 8, grav: 160, size: [2, 1], life: [0.3, 0.5], ramp: 'crust' },
    { at: 'hit', rate: 12, dur: HELD, kind: 'spark', shape: { sphere: 5 }, spread: 10, grav: 60, size: [1.5, 1], life: [0.25, 0.4], ramp: 'magma', glow: 2 },
  ],
} as const satisfies Record<string, readonly Emitter[]>;

export type BurstName = keyof typeof BURST_ROWS;
export type SteadyName = keyof typeof STEADY_ROWS;
export const BURSTS: Readonly<Record<BurstName, readonly Emitter[]>> = BURST_ROWS;
export const STEADY: Readonly<Record<SteadyName, readonly Emitter[]>> = STEADY_ROWS;
/** Is this the name of a world burst? */
export const isBurstName = (name: string): name is BurstName => name in BURSTS;
/** Is this the name of a steady world effect? */
export const isSteadyName = (name: string): name is SteadyName => name in STEADY;
