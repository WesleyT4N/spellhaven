// The effect builder: a spell's particles put together from its parts (Wes's pick: "build every effect from
// parts"). Each element has its own particles and its own physics (fire rises and flickers, water falls and
// splashes, earth arcs and bounces, wind swirls), each shape lays them out its own way (a bolt rides its shot and
// bursts where it lands, a spray fans out in front, a ring spreads all round, a wall rises in a row of pillars that
// stand while it does), and two different elements add a
// blend where they meet (steam, magma, a fiery wind, mending, mist, sand). The named spells keep their hand-made
// recipes from spellRecipes.ts; every other spell is built here, once, and kept. Numbers are Claude's picks.
import { findSpell, sizeOf, type Shape, type Size, type SpellRow } from '../game/data/spells';
import { HELD, type Emitter, type Range } from './particles';
import { RECIPES, fireHit, fireTrail, type Drawn, type Recipe } from './spellRecipes';

const E = [1, 0, 0] as const;
type Element = 'fire' | 'water' | 'earth' | 'wind';
const isElement = (r: string): r is Element => r === 'fire' || r === 'water' || r === 'earth' || r === 'wind';

/** How one element looks in one spell: `k` scales its sizes, `c` its counts, and `reach` is the shape's radius or range. */
interface Part { k: number; c: number; reach: number }
const count = (n: number, p: Part): number => Math.max(1, Math.round(n * p.c));

/** An element as a bolt: what rides the shot, and what bursts where it lands. */
const BOLT: Record<Element, (p: Part) => Recipe> = {
  fire: p => ({ fx: fireTrail(p.k), hit: fireHit(p.k) }),
  water: p => ({
    fx: [
      { at: 'shot', n: 1, follow: true, kind: 'core', size: [8 * p.k, 8 * p.k], sj: 0, life: [5, 5], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 1.2, fade: 'none' },
      { at: 'shot', n: 1, follow: true, kind: 'light', r: [18 * p.k, 18 * p.k], life: [5, 5], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.35, glow: 0.4, fade: 'none' },
      // water is heavy: drops shake off the ball and fall to the ground, where they splash
      { at: 'shot', rate: count(70, p), dur: 3, kind: 'drop', shape: { sphere: 3 * p.k }, dir: [-1, 0, 0], speed: [10, 30], spread: 14, grav: 280, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
      { at: 'shot', rate: count(30, p), dur: 3, kind: 'spark', shape: { sphere: 2 }, spread: 20, size: [1.5, 1], life: [0.2, 0.35], ramp: 'water', glow: 1.6 },
    ],
    hit: [
      { at: 'hit', n: 1, kind: 'ring', ground: true, r: [3, 26 * p.k], thick: [2.5, 0.5], life: [0.4, 0.4], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.8 },
      { at: 'hit', n: 1, kind: 'disc', ground: true, r: [4, 14 * p.k], grow: 0.4, life: [1.8, 1.8], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.8, fade: 'out' },
      { at: 'hit', n: count(30, p), kind: 'drop', shape: { sphere: 3 }, spread: 90, up: [50, 100], grav: 300, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.7, stretch: 1.4, floor: 'splash' },
      { at: 'hit', n: count(12, p), kind: 'spark', spread: 120, up: [30, 70], grav: 200, size: [1.5, 1], life: [0.25, 0.45], ramp: 'water', glow: 2 },
    ],
  }),
  earth: p => ({
    fx: [
      { at: 'shot', n: 1, follow: true, kind: 'rock', size: [8 * p.k, 8 * p.k], sj: 0, life: [5, 5], ramp: 'earth', rampFrom: 1, rampTo: 2, spin: [6, 6], fade: 'none' },
      // earth is heavy: grit trails off it and pebbles drop and bounce
      { at: 'shot', rate: count(40, p), dur: 3, kind: 'grain', shape: { sphere: 3 }, dir: [-1, 0, 0], speed: [10, 25], spread: 12, grav: 160, size: [1.5, 1.5], life: [0.4, 0.7], ramp: 'sand' },
      { at: 'shot', rate: count(10, p), dur: 3, kind: 'rock', shape: { sphere: 3 }, spread: 10, grav: 320, size: [2, 2], life: [0.9, 1.2], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
      { at: 'shot', rate: count(14, p), dur: 3, kind: 'puff', shape: { sphere: 2 }, spread: 6, up: [4, 10], size: [2.5, 6], life: [0.4, 0.6], ramp: 'sand', a: 0.7 },
    ],
    hit: [
      { at: 'hit', n: 1, kind: 'ring', ground: true, r: [3, 26 * p.k], thick: [3, 0.5], life: [0.35, 0.35], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.3 },
      { at: 'hit', n: count(16, p), kind: 'rock', shape: { sphere: 4 }, spread: 70, up: [60, 110], grav: 320, size: [3 * p.k, 2], life: [0.9, 1.3], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [4, 9] },
      { at: 'hit', t: 0.05, n: count(10, p), kind: 'puff', shape: { sphere: 4 }, radial: [10, 30], spread: 12, up: [10, 24], drag: 1.4, size: [4, 9], life: [0.6, 0.9], ramp: 'sand', a: 0.85 },
    ],
  }),
  wind: p => ({
    fx: [
      // wind has no body: streaks wind round the shot, and a few leaves ride it
      { at: 'shot', rate: count(36, p), dur: 3, kind: 'streak', shape: { ring: 4 * p.k }, swirl: [9, 12], size: [0, 0], life: [0.25, 0.35], ramp: 'wind', trail: 10, width: [1.2, 1.8], a: 0.9 },
      { at: 'shot', rate: count(12, p), dur: 3, kind: 'leaf', shape: { sphere: 3 }, swirl: [6, 9], drag: 1.5, size: [2.5, 2], life: [0.4, 0.6], ramp: 'leaf', spin: [6, 12] },
      { at: 'shot', n: 1, follow: true, kind: 'light', r: [14 * p.k, 14 * p.k], life: [5, 5], ramp: 'wind', rampFrom: 1, rampTo: 1, a: 0.3, glow: 0.3, fade: 'none' },
    ],
    hit: [
      { at: 'hit', n: count(10, p), kind: 'puff', shape: { sphere: 3 }, radial: [40, 70], spread: 10, drag: 3, size: [4, 9 * p.k], life: [0.5, 0.8], ramp: 'cloud', rampFrom: 1, a: 0.8 },
      { at: 'hit', n: count(6, p), kind: 'streak', shape: { ring: 6 }, swirl: [5, 7], radial: [20, 40], drag: 0.8, size: [0, 0], life: [0.5, 0.7], ramp: 'wind', trail: 12, width: [1.4, 2], a: 0.9 },
      { at: 'hit', n: count(10, p), kind: 'leaf', shape: { sphere: 3 }, radial: [30, 60], up: [20, 50], drag: 1.6, grav: 50, swirl: [2, 4], size: [2.5, 2], life: [0.8, 1.2], ramp: 'leaf', spin: [6, 12] },
    ],
  }),
};

/** An element as a spray: what fans out from the staff, and what comes down in the patch. `reach` is the patch's radius. */
const SPRAY: Record<Element, (p: Part) => Emitter[]> = {
  fire: p => [
    { at: 'staff', rate: count(220, p), dur: 0.5, kind: 'ember', shape: { sphere: 2 }, off: [0, 0, -8], dir: E, speed: [120, 180], spread: 20 + p.reach * 0.5, spreadH: 0.6, up: [0, 20], drag: 2.2, size: [3, 8 * p.k], life: [0.35, 0.55], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.8 },
    { at: 'staff', rate: count(36, p), dur: 0.5, kind: 'spark', off: [0, 0, -8], dir: E, speed: [130, 190], spread: 50, up: [10, 40], grav: 80, size: [1.5, 1], life: [0.25, 0.45], ramp: 'fire', glow: 2.4, stretch: 1.6 },
    { at: 'target', t: 0.15, n: count(6, p), kind: 'puff', shape: { disc: p.reach * 0.5 }, up: [15, 30], size: [3, 8], life: [0.5, 0.8], ramp: 'smoke', a: 0.85 },
    { at: 'target', n: 1, kind: 'light', r: [p.reach * 0.6, p.reach], life: [0.7, 0.7], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.55, glow: 0.5, fade: 'inout' },
  ],
  water: p => [
    { at: 'staff', rate: count(170, p), dur: 0.5, kind: 'drop', shape: { sphere: 2 }, dir: [1, 0, 0.25], speed: [60, 60 + p.reach * 1.6], spread: 16 + p.reach * 0.4, spreadY: 1.2, up: [15, 40], grav: 280, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.8, stretch: 1.6, floor: 'splash' },
    { at: 'staff', rate: count(40, p), dur: 0.5, kind: 'spark', dir: E, speed: [40, 80], spread: 30, up: [5, 25], grav: 120, size: [1.5, 1], life: [0.25, 0.45], ramp: 'water', glow: 1.8 },
    { at: 'target', t: 0.15, n: 1, kind: 'disc', r: [3, p.reach * 0.45], grow: 0.5, life: [1.6, 1.6], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.8, fade: 'out' },
  ],
  earth: p => [
    { at: 'target', n: 1, kind: 'ring', r: [2, p.reach * 0.85], thick: [2.5, 0.5], life: [0.45, 0.45], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.4 },
    { at: 'target', n: count(14, p), kind: 'rock', shape: { disc: p.reach * 0.35 }, radial: [10, 30], up: [50, 90], grav: 320, size: [2.5 * p.k, 2], life: [0.7, 1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
    { at: 'target', t: 0.05, n: count(8, p), kind: 'puff', shape: { disc: p.reach * 0.4 }, radial: [8, 20], up: [10, 22], drag: 1.6, size: [3, 8], life: [0.6, 0.9], ramp: 'sand', a: 0.8 },
    { at: 'staff', rate: count(30, p), dur: 0.35, kind: 'grain', off: [0, 0, -14], dir: E, speed: [100, 150], spread: 24, grav: 200, size: [1.5, 1.5], life: [0.3, 0.5], ramp: 'sand' },
  ],
  wind: p => [
    { at: 'staff', n: count(9, p), kind: 'streak', shape: { arc: [16, 70, 0.6] }, off: [0, 0, -14], dir: E, speed: [150 + p.reach, 170 + p.reach], drag: 0.9, size: [0, 0], life: [0.55, 0.65], ramp: 'wind', trail: 14, width: [1.8, 2.4], a: 0.9 },
    { at: 'staff', n: count(8, p), kind: 'leaf', shape: { box: [3, 8, 6] }, off: [0, 0, -14], dir: E, speed: [110, 170], spread: 30, up: [10, 30], drag: 2, grav: 60, size: [2.5, 2], life: [0.5, 0.8], ramp: 'leaf', spin: [6, 12] },
    { at: 'feet', n: count(6, p), kind: 'puff', shape: { disc: 4 }, off: [8, 0, 1], dir: E, speed: [40, 70], spread: 20, spreadH: 0.3, drag: 3, size: [3, 7], life: [0.4, 0.6], ramp: 'cloud', rampFrom: 1, a: 0.75 },
  ],
};

/** An element as a ring round the caster. `reach` is the ring's radius; a speed out of `reach * drag` carries a particle about that far. */
const RING: Record<Element, (p: Part) => Emitter[]> = {
  fire: p => [
    { at: 'feet', n: 1, kind: 'ring', r: [6, p.reach], thick: [2.5, 0.5], life: [0.4, 0.4], ramp: 'fire', rampFrom: 1, rampTo: 2, glow: 1 },
    { at: 'feet', n: 1, kind: 'light', r: [p.reach * 0.4, p.reach], life: [0.6, 0.6], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.5, glow: 0.5 },
    { at: 'feet', n: count(36, p), kind: 'ember', shape: { ring: 8 }, off: [0, 0, 4], radial: [p.reach * 1.6, p.reach * 2.4], drag: 2.4, up: [20, 50], size: [4 * p.k, 0.5], life: [0.4, 0.7], ramp: 'fire', glow: 1.9 },
    { at: 'feet', t: 0.1, n: count(10, p), kind: 'puff', shape: { ring: [6, 12] }, radial: [p.reach * 0.8, p.reach * 1.4], drag: 2, up: [15, 30], size: [3, 9], life: [0.6, 0.9], ramp: 'smoke', a: 0.85 },
  ],
  water: p => [
    { at: 'feet', n: 1, kind: 'ring', r: [6, p.reach], thick: [2.5, 0.5], life: [0.45, 0.45], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.8 },
    { at: 'feet', n: count(44, p), kind: 'drop', shape: { ring: 8 }, off: [0, 0, 8], radial: [p.reach * 1.1, p.reach * 1.7], up: [60, 100], grav: 280, size: [1.8, 1.8], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
    { at: 'feet', t: 0.3, n: 1, kind: 'disc', r: [6, p.reach * 0.8], grow: 0.6, life: [1.8, 1.8], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.7, fade: 'out' },
  ],
  earth: p => [
    { at: 'feet', n: 1, kind: 'ring', r: [8, p.reach], thick: [3, 0.5], life: [0.45, 0.45], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.3 },
    { at: 'feet', n: count(18, p), kind: 'rock', shape: { ring: 8 }, radial: [p.reach * 1.3, p.reach * 2.2], up: [50, 80], grav: 300, size: [2.5 * p.k, 2], life: [0.8, 1.1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [5, 10] },
    { at: 'feet', n: count(14, p), kind: 'puff', shape: { ring: [8, 14] }, radial: [p.reach * 0.8, p.reach * 1.2], drag: 1, up: [6, 14], size: [4, 10], grow: 0.4, life: [0.7, 1], ramp: 'sand', a: 0.8 },
  ],
  wind: p => [
    { at: 'feet', n: count(8, p), kind: 'streak', shape: { ring: [p.reach * 0.4, p.reach * 0.8] }, off: [0, 0, 8], hJ: [0, 12], swirl: [4, 6], radial: [10, 20], drag: 0.6, size: [0, 0], life: [0.7, 0.9], ramp: 'wind', trail: 14, width: [1.4, 2], a: 0.9 },
    { at: 'feet', n: count(14, p), kind: 'leaf', shape: { ring: [6, 12] }, swirl: [3, 5], radial: [p.reach * 0.8, p.reach * 1.2], drag: 0.8, up: [20, 40], grav: 30, size: [2.5, 2], life: [0.9, 1.3], ramp: 'leaf', spin: [5, 10] },
    { at: 'feet', n: count(12, p), kind: 'puff', shape: { ring: [6, 10] }, radial: [p.reach * 1.2, p.reach * 1.8], drag: 2.6, size: [4, 9], life: [0.5, 0.8], ramp: 'cloud', rampFrom: 1, a: 0.75 },
  ],
};

/**
 * An element as a wall: what rises along its line as it is raised (`len` is the line's length; the box shape is laid
 * across the aim), and what each of its pillars looks like while it stands (held at the pillar's foot), then as it
 * comes down. Fire is a column of flame, water a column of falling water, earth a stack of stones, wind a whirl.
 */
interface WallLook { rise: (p: Part, len: number) => Emitter[]; stand: (p: Part) => Emitter[]; fall: (p: Part) => Emitter[] }
const WALL: Record<Element, WallLook> = {
  fire: {
    rise: (p, len) => [
      { at: 'target', n: count(40, p), kind: 'ember', shape: { box: [2, len / 2, 0] }, up: [40, 70], spread: 6, drag: 1.5, size: [4 * p.k, 1], life: [0.4, 0.6], ramp: 'fire', glow: 1.8 },
      { at: 'target', n: 1, kind: 'light', r: [len * 0.4, len * 0.6], life: [0.6, 0.6], ramp: 'fire', rampFrom: 2, rampTo: 3, a: 0.5, glow: 0.5, fade: 'inout' },
    ],
    stand: p => [
      { at: 'hit', rate: count(22, p), dur: HELD, kind: 'flame', shape: { box: [2.5, 2.5, 0] }, up: [18, 28], spread: 2, size: [8 * p.k, 2], sj: 0.25, life: [0.45, 0.65], ramp: 'fire', rampFrom: 1, rampTo: 1, glow: 1.6 },
      { at: 'hit', rate: count(4, p), dur: HELD, kind: 'spark', shape: { disc: 3 }, off: [0, 0, 10], up: [30, 50], spread: 10, size: [2, 1], life: [0.4, 0.6], ramp: 'fire', glow: 2.2 },
    ],
    fall: p => [
      { at: 'hit', n: count(6, p), kind: 'puff', shape: { disc: 3 }, off: [0, 0, 4], up: [15, 25], size: [3, 8], life: [0.6, 0.9], ramp: 'smoke', a: 0.8 },
      { at: 'hit', n: count(6, p), kind: 'spark', shape: { disc: 3 }, up: [20, 40], spread: 20, grav: 60, size: [1.5, 1], life: [0.3, 0.5], ramp: 'fire', glow: 2 },
    ],
  },
  water: {
    rise: (p, len) => [
      { at: 'target', n: count(50, p), kind: 'drop', shape: { box: [2, len / 2, 0] }, up: [70, 110], spread: 8, grav: 300, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
      { at: 'target', n: 1, kind: 'disc', r: [4, len * 0.5], grow: 0.4, life: [1.6, 1.6], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.7, fade: 'out' },
    ],
    // a fountain that falls back on itself: drops thrown up the middle, falling all round it
    stand: p => [
      { at: 'hit', rate: count(30, p), dur: HELD, kind: 'drop', shape: { disc: 1.5 }, up: [80, 95], spread: 7, grav: 300, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
      { at: 'hit', n: 1, follow: true, kind: 'disc', r: [5, 7], life: [1e6, 1e6], ramp: 'water', rampFrom: 1, rampTo: 2, a: 0.6, fade: 'none' },
    ],
    fall: p => [
      { at: 'hit', n: count(14, p), kind: 'drop', shape: { sphere: 3 }, off: [0, 0, 12], spread: 40, grav: 300, size: [2, 2], life: [2, 2], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.6, stretch: 1.4, floor: 'splash' },
    ],
  },
  earth: {
    rise: (p, len) => [
      { at: 'target', n: count(30, p), kind: 'rock', shape: { box: [3, len / 2, 0] }, up: [40, 70], grav: 320, size: [2.5 * p.k, 2], life: [0.7, 1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
      { at: 'target', t: 0.05, n: count(14, p), kind: 'puff', shape: { box: [4, len / 2, 0] }, up: [8, 18], drag: 1.4, size: [4, 9], life: [0.6, 0.9], ramp: 'sand', a: 0.8 },
    ],
    // three stones stacked, still while the wall stands (they stay on the pillar and go with it), and grit trickling off them
    stand: p => [
      { at: 'hit', n: 1, follow: true, kind: 'rock', off: [0, 0, 4], size: [10 * p.k, 10 * p.k], sj: 0, life: [1e6, 1e6], ramp: 'earth', rampFrom: 2, rampTo: 2, fade: 'none' },
      { at: 'hit', n: 1, follow: true, kind: 'rock', off: [0, 0, 12], size: [8 * p.k, 8 * p.k], sj: 0, life: [1e6, 1e6], ramp: 'earth', rampFrom: 1, rampTo: 1, fade: 'none' },
      { at: 'hit', n: 1, follow: true, kind: 'rock', off: [0, 0, 19], size: [6 * p.k, 6 * p.k], sj: 0, life: [1e6, 1e6], ramp: 'earth', rampFrom: 1, rampTo: 1, fade: 'none' },
      { at: 'hit', rate: count(3, p), dur: HELD, kind: 'grain', shape: { disc: 4 }, off: [0, 0, 18], grav: 160, size: [1.5, 1.5], life: [0.4, 0.6], ramp: 'sand' },
    ],
    fall: p => [
      { at: 'hit', n: count(10, p), kind: 'rock', shape: { sphere: 4 }, off: [0, 0, 10], spread: 40, up: [20, 50], grav: 320, size: [3 * p.k, 2], life: [0.8, 1.1], ramp: 'earth', rampFrom: 1, rampTo: 1, floor: 'bounce', spin: [3, 8] },
      { at: 'hit', n: count(6, p), kind: 'puff', shape: { disc: 4 }, up: [6, 14], drag: 1.4, size: [4, 9], life: [0.6, 0.9], ramp: 'sand', a: 0.8 },
    ],
  },
  wind: {
    rise: (p, len) => [
      { at: 'target', n: count(16, p), kind: 'streak', shape: { box: [3, len / 2, 0] }, swirl: [6, 9], up: [40, 60], drag: 0.8, size: [0, 0], life: [0.5, 0.7], ramp: 'wind', trail: 12, width: [1.4, 2], a: 0.9 },
      { at: 'target', n: count(10, p), kind: 'leaf', shape: { box: [3, len / 2, 0] }, swirl: [3, 5], up: [30, 50], drag: 1.2, grav: 40, size: [2.5, 2], life: [0.8, 1.1], ramp: 'leaf', spin: [6, 12] },
    ],
    // a little whirlwind: streaks winding up round the pillar, carrying leaves
    stand: p => [
      { at: 'hit', rate: count(10, p), dur: HELD, kind: 'streak', shape: { ring: 5 }, swirl: [8, 11], up: [22, 32], size: [0, 0], life: [0.6, 0.8], ramp: 'wind', trail: 10, width: [1.2, 1.8], a: 0.85 },
      { at: 'hit', rate: count(3, p), dur: HELD, kind: 'leaf', shape: { ring: 4 }, swirl: [6, 8], up: [16, 26], size: [2.5, 2], life: [0.8, 1.1], ramp: 'leaf', spin: [6, 12] },
    ],
    fall: p => [
      { at: 'hit', n: count(6, p), kind: 'puff', shape: { ring: 4 }, radial: [30, 50], drag: 3, size: [4, 8], life: [0.5, 0.7], ramp: 'cloud', rampFrom: 1, a: 0.75 },
      { at: 'hit', n: count(5, p), kind: 'leaf', shape: { sphere: 3 }, off: [0, 0, 12], radial: [20, 40], grav: 50, drag: 1.6, size: [2.5, 2], life: [0.8, 1.1], ramp: 'leaf', spin: [6, 12] },
    ],
  },
};

/** The staff driven into the ground as a wall is raised: a ring of the element round the mage's feet. */
const WALL_STAMP: Record<Element, Emitter> = {
  fire: { at: 'feet', n: 1, kind: 'ring', r: [3, 14], thick: [2, 0.5], life: [0.3, 0.3], ramp: 'fire', rampFrom: 1, rampTo: 2, glow: 1 },
  water: { at: 'feet', n: 1, kind: 'ring', r: [3, 14], thick: [2, 0.5], life: [0.35, 0.35], ramp: 'water', rampFrom: 1, rampTo: 2, glow: 0.8 },
  earth: { at: 'feet', n: 1, kind: 'ring', r: [3, 14], thick: [2.5, 0.5], life: [0.35, 0.35], ramp: 'earth', rampFrom: 1, rampTo: 1, glow: 0.3 },
  wind: { at: 'feet', n: 1, kind: 'ring', r: [3, 16], thick: [1.5, 0.5], life: [0.3, 0.3], ramp: 'wind', rampFrom: 1, glow: 0.4 },
};

/** What two different elements make where they meet: one emitter laid where the spell lands. */
type Pair = 'fire+water' | 'earth+fire' | 'fire+wind' | 'earth+water' | 'water+wind' | 'earth+wind';
const BLEND: Record<Pair, Omit<Emitter, 'at'>> = {
  'fire+water': { n: 24, kind: 'puff', shape: { sphere: 6 }, radial: [20, 40], drag: 2, up: [20, 40], size: [5, 13], grow: 0.5, life: [0.9, 1.3], ramp: 'steam', a: 0.95 },
  'earth+fire': { n: 16, kind: 'drop', shape: { sphere: 4 }, spread: 80, up: [40, 80], grav: 300, size: [2, 2], life: [2, 2], ramp: 'magma', rampFrom: 1, rampTo: 3, glow: 1.8, stretch: 1, floor: 'splash', splash: 'magma', splashSize: 0.7 },
  'fire+wind': { n: 10, kind: 'streak', shape: { sphere: 6 }, swirl: [5, 8], radial: [20, 40], drag: 1, size: [0, 0], life: [0.4, 0.6], ramp: 'fire', rampTo: 3, trail: 10, width: [1.2, 2], glow: 1.4 },
  'earth+water': { n: 12, kind: 'plus', shape: { disc: 14 }, off: [0, 0, 4], hJ: [0, 16], up: [16, 26], drag: 0.6, size: [6, 6], sj: 0.1, life: [0.9, 1.3], ramp: 'heal', rampFrom: 1, rampTo: 1, glow: 1.6 },
  'water+wind': { n: 18, kind: 'puff', shape: { disc: 16 }, off: [0, 0, 3], hJ: [0, 7], radial: [10, 24], spreadH: 0.2, size: [6, 12], life: [1.2, 1.8], ramp: 'steam', a: 0.5, fade: 'inout' },
  'earth+wind': { n: 60, kind: 'grain', shape: { ring: [6, 12] }, hJ: [0, 10], swirl: [5, 7], radial: [30, 50], drag: 0.6, up: [15, 40], grav: 20, size: [1.5, 1.5], sj: 0.4, life: [0.6, 1], ramp: 'sand' },
};
const isPair = (key: string): key is Pair => key in BLEND;

/** The reach the parts above were written and tuned for. A built spray or ring is laid out at this size, then `fitted` to its spell's. */
const DRAWN: Record<'spray' | 'ring', Record<Size, Drawn>> = {
  spray: { one: { dist: 30, radius: 26 }, twice: { dist: 40, radius: 44 }, two: { dist: 38, radius: 34 } },
  ring: { one: { dist: 0, radius: 40 }, twice: { dist: 0, radius: 52 }, two: { dist: 0, radius: 48 } },
};
/** The length of wall that takes the counts above. */
const WALL_DRAWN = 40;

/** A spell's elements, each with how it looks in it: the same element twice is one bigger, fuller part; two different ones share the space. */
function partsOf(spell: SpellRow): Array<[Element, Part]> {
  const els = spell.runes.filter(isElement), size = sizeOf(spell.runes), shape = spell.shape;
  const reach = shape.kind === 'bolt' ? shape.range : shape.kind === 'wall' ? shape.len / 2 : DRAWN[shape.kind][size].radius;
  return size === 'twice' && els[0] ? [[els[0], { k: 1.4, c: 1.5, reach }]]
    : els.map(el => [el, { k: size === 'two' ? 0.8 : 1, c: size === 'two' ? 0.6 : 1, reach }]);
}

const times = (r: Range, k: number): Range => typeof r === 'number' ? r * k : [r[0] * k, r[1] * k];
/** The most a wider spell adds to the particles put out, so a very wide one does not weigh on a phone. */
const MOST_MORE = 2;

/**
 * An emitter written for one reach, laid out for another. What comes down in the patch or spreads from his feet is
 * `wide` times as wide; what is thrown ahead of him goes `far` times as far. A wider patch is filled by more particles
 * and by bigger clouds and flames, so it is as full as the small one was.
 */
function fit(e: Emitter, wide: number, far: number): Emitter {
  const thrown = e.dir !== undefined && e.dir[0] > 0.5, more = Math.max(0.5, Math.min(MOST_MORE, wide));
  const flat = e.kind === 'ring' || e.kind === 'light' || e.kind === 'disc', soft = e.kind === 'puff' || e.kind === 'ember';
  const out: Emitter = { ...e };
  if (e.speed !== undefined && thrown) out.speed = times(e.speed, far);
  if (e.spread !== undefined && thrown) out.spread = e.spread * wide;
  if (e.off && thrown) out.off = [e.off[0] * far, e.off[1], e.off[2]];
  if (!thrown && e.at !== 'staff') {
    if (e.shape) out.shape = {
      ...e.shape,
      ...(e.shape.disc !== undefined ? { disc: e.shape.disc * wide } : {}),
      ...(e.shape.ring !== undefined ? { ring: times(e.shape.ring, wide) } : {}),
      ...(e.shape.box ? { box: [e.shape.box[0] * wide, e.shape.box[1] * wide, e.shape.box[2]] as const } : {}),
    };
    if (e.radial !== undefined) out.radial = times(e.radial, wide);
    if (e.r) out.r = [e.r[0], times(e.r[1], wide)];
  }
  if (!flat && e.n !== undefined && e.n > 1) out.n = Math.round(e.n * more);
  if (e.rate !== undefined) out.rate = e.rate * more;
  if (soft && e.size) out.size = [e.size[0] * Math.sqrt(more), e.size[1] * Math.sqrt(more)];
  return out;
}

/** A spray's or a ring's recipe laid out for the reach its spell has now. */
export function fitted(recipe: Recipe, drawn: Drawn, shape: Shape): Recipe {
  if (shape.kind !== 'spray' && shape.kind !== 'ring') return recipe;
  const dist = shape.kind === 'spray' ? shape.dist : 0;
  const wide = shape.radius / drawn.radius, far = (dist + shape.radius) / (drawn.dist + drawn.radius);
  return { fx: recipe.fx.map(e => fit(e, wide, far)), hit: recipe.hit };
}

/** Build a spell's effect from its parts. */
export function buildRecipe(spell: SpellRow): Recipe {
  const shape = spell.shape, fx: Emitter[] = [], hit: Emitter[] = [];
  for (const [el, p] of partsOf(spell)) {
    if (shape.kind === 'bolt') { const r = BOLT[el](p); fx.push(...r.fx); hit.push(...r.hit); }
    else if (shape.kind === 'spray') fx.push(...SPRAY[el](p));
    else if (shape.kind === 'wall') fx.push(WALL_STAMP[el], ...WALL[el].rise({ ...p, c: p.c * Math.min(MOST_MORE, shape.len / WALL_DRAWN) }, shape.len));
    else fx.push(...RING[el](p));
  }
  const pair = [...new Set(spell.runes.filter(isElement))].sort().join('+');
  if (isPair(pair)) {
    const blend = BLEND[pair];
    if (shape.kind === 'bolt') hit.push({ ...blend, at: 'hit', t: 0.05 });
    else if (shape.kind === 'spray' || shape.kind === 'wall') fx.push({ ...blend, at: 'target', t: 0.15 });
    else fx.push({ ...blend, at: 'feet', t: 0.1 });
  }
  const recipe: Recipe = { fx, hit };
  return shape.kind === 'spray' || shape.kind === 'ring' ? fitted(recipe, DRAWN[shape.kind][sizeOf(spell.runes)], shape) : recipe;
}

/** How a standing pillar of a wall spell looks, and how it comes down, built from the spell's parts and kept. */
export interface PillarLook { stand: Emitter[]; fall: Emitter[] }
const pillars = new Map<string, PillarLook>();
export function pillarLook(id: string): PillarLook | undefined {
  const have = pillars.get(id);
  if (have) return have;
  const spell = findSpell(id);
  if (!spell || spell.shape.kind !== 'wall') return undefined;
  const look: PillarLook = { stand: [], fall: [] };
  for (const [el, p] of partsOf(spell)) { look.stand.push(...WALL[el].stand(p)); look.fall.push(...WALL[el].fall(p)); }
  pillars.set(id, look);
  return look;
}

const built = new Map<string, { reach: string; recipe: Recipe }>();
/** A reach as one word. The asset lab can change a spell's while the page is open, and its effect is then laid out again. */
const reachKey = (s: Shape): string => s.kind === 'bolt' ? 'bolt' : s.kind === 'ring' ? `${s.radius}` : s.kind === 'wall' ? `${s.len}` : `${s.dist} ${s.radius}`;
/** The effect of the spell with this id, laid out to the spell's reach and kept: a named spell's own recipe, or one built from its parts. */
export function recipeFor(id: string): Recipe | undefined {
  const spell = findSpell(id);
  if (!spell) return undefined;
  const reach = reachKey(spell.shape), have = built.get(id);
  if (have?.reach === reach) return have.recipe;
  const own = RECIPES.get(id);
  const recipe = !own ? buildRecipe(spell) : own.drawn ? fitted(own, own.drawn, spell.shape) : own;
  built.set(id, { reach, recipe });
  return recipe;
}
