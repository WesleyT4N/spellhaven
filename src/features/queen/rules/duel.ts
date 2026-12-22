// The duel with the mage queen. She waits before her throne until the mage comes up to her, asks for her tower back, and the
// door shuts. Then she makes a row of spells, one after another: a stone lights up to warn of each, and a spell of the opposite
// element landing on her before it leaves her breaks it (and gives back the mana it cost). After the row she is open for as long as
// the stage says for that many broken ones, and only then do his hits do all they can; the rest of the time her guard takes half. It
// is a harder row at each quarter of her health (tables.ts). When it runs out she is gone for good.
//
// Her state (`Actor.state`) is the name of the clip she shows. If he is knocked out or leaves, she is back at her throne with
// all her health and he can try again. The rules of her spells once they have left her are in spells.ts.
import { moveActor, TILE } from '../../../game/area';
import { alive, setState, type Actor } from '../../../game/actors';
import { STEP_HZ } from '../../../game/clock';
import { spellRow } from '../../../game/data/spells';
import { landEffect } from '../../../game/effects';
import type { GameEvent } from '../../../game/events';
import { actorsHere, areaHere, stateIn } from '../../../game/here';
import { isDown } from '../../../game/hitFeel';
import { spawnMonster } from '../../../game/monsters';
import { pick, rand } from '../../../game/rng';
import { manaCost } from '../../../game/skills';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { HALL, HER_PLACE, HER_SPOTS } from './hall';
import { stageOf } from './reading';
import { cast, stepPerils, type Peril } from './spells';
import { DUEL, OPPOSITE, QUEEN, STAGES, STONES, type Element } from './tables';

/** What she is doing while the duel is on. */
type Act = 'glide' | 'warn' | 'cast' | 'flinch' | 'open' | 'rise' | 'breath' | 'wake';

export interface DuelState {
  /** She waits for him; she speaks; they fight; she is gone, for good. */
  phase: 'waits' | 'asks' | 'fight' | 'over';
  /** Steps into the phase. */
  t: number;
  /** She has spoken to him before. */
  met: boolean;
  act: Act;
  /** Steps into the act. */
  actT: number;
  /** 0 to 3: an index into STAGES. */
  stage: number;
  /** The spell being warned of or cast, and how many times running it is the same one. */
  element: Element | null; again: number;
  /** Spells made and broken in this row, and how long she is open after it. */
  row: number; broken: number; openFor: number;
  /** Where she glides to. */
  to: { x: number; y: number };
  /** Her spells on their way, and how many there have been (each has its own number). */
  spells: Peril[]; made: number;
}

export const newDuel = (): DuelState => ({
  phase: 'waits', t: 0, met: false, act: 'breath', actT: 0, stage: 0, element: null, again: 0, row: 0, broken: 0, openFor: 0,
  to: { ...HER_PLACE }, spells: [], made: 0,
});

/** The queen, while she stands in her hall. */
export const herself = (world: World): Actor | undefined => stateIn(world, HALL).actors.find(a => a.row === QUEEN && alive(a));
/** The stage her health puts her in. */
function stageFor(her: Actor): number {
  let n = 0;
  STAGES.forEach((s, i) => { if (her.hp <= her.maxHp * s.under) n = i; });
  return n;
}

function begin(d: DuelState, act: Act): void { d.act = act; d.actT = 0; }

/** She is back before her throne with all her health, and waits. */
function settleHer(world: World, her: Actor): void {
  const d = world.duel;
  world.duel = { ...newDuel(), met: d.met, made: d.made };
  her.x = HER_PLACE.x; her.y = HER_PLACE.y; her.hp = her.maxHp;
  setState(her, 'idle');
}

/** Which spell of the mage's this effect came from: the last one that went off or burst before it. */
function spellBehind(events: readonly GameEvent[], at: number): string | null {
  for (let i = at; i >= 0; i--) {
    const e = events[i];
    if (e?.type === 'shot-burst') return e.spell;
    if (e?.type === 'spell-cast') return e.spell;
  }
  return null;
}

/** Did a spell of the mage's of the element that breaks hers land on her this step? Gives back the mana it cost if so. */
function answered(world: World, events: GameEvent[], her: Actor, element: Element): boolean {
  const i = events.findIndex(e => e.type === 'effect-landed' && e.source === world.mage.id && e.target.kind === 'actor' && e.target.id === her.id
    && e.effect.tag === OPPOSITE[element] && e.effect.react !== false);
  if (i < 0) return false;
  const spell = spellBehind(events, i);
  const mana = spell === null ? 0 : manaCost(world, spellRow(spell).mana);
  if (mana > 0) landEffect(world, events, { tag: 'heal', mana }, { id: world.mage.id, team: world.mage.team }, { kind: 'actor', id: world.mage.id }, world.mage.x, world.mage.y);
  return true;
}

/** Somewhere else to stand: not too near the mage, and not where she is. */
function nextSpot(world: World, her: Actor): { x: number; y: number } {
  const m = world.mage, far = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
  const good = HER_SPOTS.filter(s => far(s, m) >= 90 && far(s, m) <= 260 && far(s, her) >= 40);
  return { ...pick(world.rng, good.length ? good : HER_SPOTS) };
}

/** The next stone to light: any of the stage's but the last one (with only two, never the same more than twice running). */
function nextStone(world: World): Element {
  const d = world.duel, all = stageOf(world).stones;
  const others = all.filter(e => e !== d.element);
  const same = d.element !== null && all.length <= 2 && d.again < 2 && rand(world.rng) < 0.4;
  const e = same && d.element !== null ? d.element : pick(world.rng, others);
  d.again = e === d.element ? d.again + 1 : 1;
  return e;
}

/** She is free to start something new: a new stage first if her health calls for one, else off to another spot. */
function moveOn(world: World, events: GameEvent[], her: Actor): void {
  const d = world.duel, stage = stageFor(her);
  d.row = 0; d.broken = 0;
  if (stage > d.stage) {
    d.stage = stage;
    setState(her, 'idle');
    begin(d, 'wake');
    events.push({ type: 'queen-stage', stage, x: her.x, y: her.y });
    return;
  }
  d.to = nextSpot(world, her);
  setState(her, 'walk');
  begin(d, 'glide');
  events.push({ type: 'queen-glides', x: her.x, y: her.y });
}

function warn(world: World, events: GameEvent[], her: Actor): void {
  const d = world.duel, element = nextStone(world);
  d.element = element;
  d.row++;
  setState(her, `${element}-windup`); her.t = 0;
  begin(d, 'warn');
  events.push({ type: 'queen-warns', element, steps: stageOf(world).warn, x: her.x, y: her.y });
}

/** A spell of the row is over, broken or cast: the next one, or what the row has earned him. */
function afterSpell(world: World, events: GameEvent[], her: Actor): void {
  const d = world.duel, stage = stageOf(world);
  if (d.row < stage.chain) { warn(world, events, her); return; }
  d.openFor = stage.open[Math.min(d.broken, stage.open.length - 1)] ?? 0;
  if (d.openFor <= 0) { setState(her, 'idle'); begin(d, 'breath'); return; }
  setState(her, 'sink');
  begin(d, 'open');
  events.push({ type: 'queen-open', steps: d.openFor, x: her.x, y: her.y });
}

/** How long `sink` and `open-hurt` hold before she shows `open` again, in steps. */
const SINK = 60, SORE = 30;

function fight(world: World, events: GameEvent[], her: Actor): void {
  const d = world.duel, stage = stageOf(world), element = d.element;
  d.actT++;
  switch (d.act) {
    case 'wake': if (d.actT >= DUEL.wake) moveOn(world, events, her); break;
    case 'breath': if (d.actT >= DUEL.breath) moveOn(world, events, her); break;
    case 'rise': if (d.actT >= DUEL.rise) moveOn(world, events, her); break;
    case 'glide': {
      const dx = d.to.x - her.x, dy = d.to.y - her.y, far = Math.hypot(dx, dy), s = Math.min(far, DUEL.glideSpeed / STEP_HZ);
      const moved = far > 1 && moveActor(areaHere(world), actorsHere(world), her, dx / far * s, dy / far * s);
      if (!moved || d.actT >= DUEL.glide) warn(world, events, her);
      break;
    }
    case 'warn':
    case 'cast':
      if (!element) { moveOn(world, events, her); break; }
      // it can be broken until it has left her
      if ((d.act === 'warn' || d.actT < DUEL.release) && answered(world, events, her, element)) {
        d.broken++;
        events.push({ type: 'queen-broken', element, x: her.x, y: her.y });
        if (d.row >= stage.chain) { afterSpell(world, events, her); break; }
        setState(her, 'hurt'); her.t = 0;
        begin(d, 'flinch');
      } else if (d.act === 'warn') {
        if (d.actT >= stage.warn) { setState(her, `${element}-attack`); begin(d, 'cast'); }
      } else if (d.actT === DUEL.release) {
        events.push({ type: 'queen-cast', element, x: her.x, y: her.y });
        cast(world, her, element);
      } else if (d.actT >= DUEL.cast) afterSpell(world, events, her);
      break;
    case 'flinch': if (d.actT >= DUEL.flinch) afterSpell(world, events, her); break;
    case 'open':
      if (events.some(e => e.type === 'actor-hurt' && e.actor === her.id && !e.dot)) { setState(her, 'open-hurt'); her.t = 0; }
      else if ((her.state === 'sink' && her.t >= SINK) || (her.state === 'open-hurt' && her.t >= SORE)) setState(her, 'open');
      if (d.actT >= d.openFor) {
        setState(her, 'rise');
        begin(d, 'rise');
        events.push({ type: 'queen-rose', x: her.x, y: her.y });
      }
      break;
  }
}

/** Her stones crack one after another, then she is gone. */
function ending(world: World, events: GameEvent[]): void {
  const d = world.duel;
  if (d.t > DUEL.gone) return;
  d.t++;
  STONES.forEach((element, i) => { if (d.t === DUEL.crack + i * DUEL.crackGap) events.push({ type: 'stone-cracked', element, x: d.to.x, y: d.to.y }); });
  if (d.t === DUEL.gone) events.push({ type: 'queen-gone', x: d.to.x, y: d.to.y });
}

function stepDuel(world: World, events: GameEvent[]): void {
  const d = world.duel, m = world.mage;
  if (d.phase === 'over') { ending(world, events); return; }
  if (m.area !== HALL) {
    const her = herself(world);
    if (d.phase !== 'waits' && her) settleHer(world, her);
    return;
  }
  const fell = events.find(e => e.type === 'actor-died' && e.row === QUEEN);
  if (fell?.type === 'actor-died') {
    world.duel = { ...newDuel(), met: true, made: d.made, phase: 'over', to: { x: fell.x, y: fell.y } };
    events.push({ type: 'duel-won', x: fell.x, y: fell.y });
    return;
  }
  const her = herself(world) ?? spawnMonster(world, HALL, QUEEN, 'queen', HER_PLACE.x, HER_PLACE.y);
  her.t++;
  if (isDown(world)) {
    // he is down: what she had on its way is gone, and she stands and looks at him until he wakes
    if (d.phase !== 'waits') { d.phase = 'waits'; d.t = 0; d.spells = []; setState(her, 'idle'); }
    return;
  }
  if (world.monsters.calm) return;
  d.t++;
  switch (d.phase) {
    case 'waits':
      if (her.hp < her.maxHp || her.x !== HER_PLACE.x || her.y !== HER_PLACE.y) settleHer(world, her);
      if (m.y > DUEL.ask * TILE && !events.some(e => e.type === 'actor-hurt' && e.actor === her.id)) return;
      world.duel.phase = 'asks'; world.duel.t = 0;
      events.push({ type: 'queen-asks', first: !d.met, x: her.x, y: her.y });
      break;
    case 'asks':
      if (d.t < (d.met ? DUEL.askAgain : DUEL.askFirst)) return;
      d.phase = 'fight'; d.t = 0; d.met = true;
      events.push({ type: 'duel-began', x: her.x, y: her.y });
      moveOn(world, events, her);
      break;
    case 'fight':
      fight(world, events, her);
      stepPerils(world, events, her);
      break;
  }
}

export const queenRules: FeatureRules = { foes: stepDuel };
