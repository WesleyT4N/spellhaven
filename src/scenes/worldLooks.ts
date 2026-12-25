// What plays in a world and lasts longer than the event that started it: effects, pickup notes, remarks over heads, a
// felled tree on its way down, the domes, the weather, the way the mage moves his feet. All of it is looks only: none is
// part of the World, none is saved, and nothing here changes the game. The play scene (play.ts) keeps one beside its
// World, tells it what each step reported (`onEvents`) and then has it take the same step (`step`); the stage
// (worldStage.ts) draws it. What shows on the HUD is not here: the messages, the quest tracker and the circle at an exit
// are the scene's own.
import { newViews } from '../features/views';
import type { FeatureView } from '../features/kinds';
import { vecOf } from '../game/actors';
import { BENCH_USE } from '../game/alchemy';
import type { GameEvent } from '../game/events';
import { onStairs } from '../game/crossing';
import { floating } from '../game/furniture';
import { stepFx, type Fx } from '../game/fx';
import { areaHere } from '../game/here';
import type { World } from '../game/world';
import { staffTip, type MageMove } from './characterView';
import { BarrierView, defenseFx, moatFx, slowedFx } from './defenseView';
import { floatLift } from './furnitureView';
import { HitFeelView } from './hitFeelView';
import { remainsFromEvents, spitFx, stepRemains, type Remains } from './monsterView';
import { notesFromEvents, stepNotes, type Note } from './notes';
import { ParticleFx } from './particleFx';
import { propFx } from './propFx';
import { propSprite } from './propStage';
import { remarksFromEvents, stepRemarks, type Remark } from './remarks';
import { ShieldView } from './shieldView';
import type { SoundName } from './sound';
import { TimberView } from './timberView';
import { brewFx } from './towerView';
import { WeatherView } from './weatherFx';
import { fxFromEvents, statesFx } from './worldFx';

/** How a step of the World went, for what plays in it. */
export interface Stepped {
  /** How far the mage moved in it. */
  dx: number;
  dy: number;
  /** The World stood still: a hit pause, or he is on his way through an exit. */
  frozen: boolean;
  /** He was on his way through an exit as it began. */
  crossing: boolean;
}

/** What the looks need of the scene they are in: whether somebody is on the screen, and a sound that comes from a look and not from an event. */
export interface Around { inView(who: string): boolean; play(sound: SoundName): void }

export class WorldLooks implements MageMove {
  /** Effects drawn from sheets. */
  readonly fx: Fx[] = [];
  /** The effects drawn as toon particles on the stage (particleFx.ts): the spells', and nearly every other. */
  readonly particles = new ParticleFx();
  /** Pickup notes floating over the world. */
  readonly notes: Note[] = [];
  /** What villagers are saying over their heads (remarks.ts). */
  readonly remarks: Remark[] = [];
  /** Monsters that have died, playing their death where they fell. */
  readonly remains: Remains[] = [];
  /** The screen kick, flashes, recoil and damage numbers. */
  readonly feel = new HitFeelView();
  /** Trees being cut: which are shaking or falling. */
  readonly timber = new TimberView();
  readonly weather = new WeatherView();
  /** What the features show from frame to frame (src/features/): the last mage's old spells and her scenes, and so on. */
  readonly views: readonly FeatureView[] = newViews();
  /** The barriers' domes: asleep, raised and going out. */
  barriers = new BarrierView();
  /** The dome over the inn on a night with a shield. */
  shield = new ShieldView();
  /** How the mage moved during this step of a cast: the way he faces (cast-walk clip), any other way (the sidestep clip) or not at all. */
  shuffling: 'forward' | 'strafe' | null = null;
  /** He moved this step while locked onto a foe, and not toward it: the guard-step clip plays in place of the walk. */
  guarding = false;

  /** Another World is shown in this one's place, with nothing playing in it yet. */
  clear(): void {
    this.stopEffects();
    this.notes.length = 0; this.remarks.length = 0; this.remains.length = 0;
    this.feel.clear(); this.timber.clear();
    this.barriers = new BarrierView(); this.shield = new ShieldView();
  }
  private stopEffects(): void { this.fx.length = 0; this.particles.clear(); }

  /** Start what a step's events call for, and stop what they put an end to. */
  onEvents(events: GameEvent[], world: World): void {
    fxFromEvents(this.particles, events);
    this.particles.onEvents(events, world);
    this.weather.onEvents(events);
    defenseFx(this.particles, events);
    this.barriers.onEvents(events);
    this.shield.onEvents(events, this.particles);
    for (const v of this.views) v.onEvents(events, this.particles, world);
    this.feel.onEvents(events, this.fx, this.particles, world.mage.id);
    this.timber.onEvents(events, this.particles);
    remainsFromEvents(this.remains, events);
    notesFromEvents(this.notes, events);
    remarksFromEvents(this.remarks, events);
    if (events.some(e => e.type === 'mage-woke')) this.stopEffects();
    // a new area: nothing playing follows him there
    if (events.some(e => e.type === 'area-changed')) { this.stopEffects(); this.notes.length = 0; this.remarks.length = 0; for (const v of this.views) v.clear(); }
    // whatever a request clears off the map goes in a puff of dust
    for (const e of events) if (e.type === 'request-cleared') this.particles.burst('death-puff', e.x, e.y);
    for (const e of events) {
      if (e.type !== 'day-ended' && e.type !== 'rested') continue;
      this.stopEffects(); this.notes.length = 0;
      if (e.type === 'day-ended') this.remains.length = 0;
    }
  }

  /** One step of everything that plays, after the World's. A hit pause holds it all but the numbers, so an impact's first frame stays up for as long as the world stands still. */
  step(world: World, how: Stepped, around: Around): void {
    const { frozen } = how;
    if (!frozen) {
      this.shuffling = castMove(world, how.dx, how.dy);
      this.guarding = guardMove(world, how.dx, how.dy);
      stepFx(this.fx);
      stepNotes(this.notes);
      stepRemarks(this.remarks, who => around.inView(who));
    }
    if (!frozen || onStairs(world)) this.burnOn(world); // the fire burns on while he walks the stairs
    this.feel.step(frozen && !how.crossing); // on his way through an exit the world stands still too, but nobody was struck: the picture must not shudder
    if (frozen) return;
    stepRemains(this.remains, this.particles);
    this.timber.step(world, this.particles);
    this.barriers.step(world, this.particles);
    this.shield.step(world, this.particles);
    // a tree coming down: its crown lands with a thud that kicks the screen
    for (const crash of this.timber.takeCrashes()) { this.feel.thud(crash.side, 0, 2); around.play('tree-crash'); }
    for (const v of this.views) { const thud = v.takeThud?.(); if (thud) { this.feel.thud(0, 1, thud.tier); around.play(thud.sound); } }
  }

  /** A step of what goes on even while the World stands still for a cutscene: what burns and smokes, and the wind. */
  burnOn(world: World): void {
    this.holdSteady(world);
    this.particles.step(world, staffTip(world, this));
  }

  /**
   * Hold the steady toon effects for another step (particleFx.ts): what burns, smokes or drips on the props here
   * (propFx.ts, a floating piece where it floats), a brew on the bench, frost on slowed monsters, globs in flight,
   * the pillars of a wall spell.
   * Held from the step, not the draw, so they run the same when steps go by undrawn (the dev tools' scripts).
   */
  private holdSteady(world: World): void {
    const parts = this.particles, lift = floatLift(world), held = floating(world);
    const up = held && { ...held, y: held.y - lift };
    for (const p of areaHere(world).props) propFx(parts, p, propSprite(world, p));
    if (up) propFx(parts, up, propSprite(world, up));
    if (up?.use === BENCH_USE) brewFx(parts, world, [up]); else brewFx(parts, world);
    slowedFx(parts, world);
    moatFx(parts, world);
    statesFx(parts, world);
    spitFx(parts, world);
    parts.pillars(world);
    this.weather.step(world);
    for (const v of this.views) v.step(world, parts);
  }
}

/** How squarely a move of (dx, dy) goes the way the mage faces: 1 straight on, 0 sideways, -1 straight back. */
function onward(world: World, dx: number, dy: number): number {
  const v = vecOf(world.mage.dir);
  return (dx * v.x + dy * v.y) / (Math.hypot(dx, dy) * Math.hypot(v.x, v.y));
}
/** Within about 50 degrees of his facing is walking forward; sideways and backwards are a sidestep. */
const FORWARD = 0.64;

/** Which way a move during a cast goes, against the way he faces (his facing is locked while he casts). */
function castMove(world: World, dx: number, dy: number): 'forward' | 'strafe' | null {
  if (world.mage.state !== 'cast' || (!dx && !dy)) return null;
  return onward(world, dx, dy) > FORWARD ? 'forward' : 'strafe';
}

/** Locked onto a foe and walking any way but toward it: he sidesteps or backs off still facing it (the guard-step clip). */
function guardMove(world: World, dx: number, dy: number): boolean {
  const m = world.mage;
  return m.state === 'walk' && m.lock !== null && (!!dx || !!dy) && onward(world, dx, dy) <= FORWARD;
}
