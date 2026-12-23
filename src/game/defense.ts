// The defense night. Stream I owns this file: the three defenses the mage places, the evening the villagers
// shelter in the inn, the night itself (waves of monsters walking in from the gates to break down the inn's door),
// and how it ends.
//
// Decided: the night is the seventh day of the week; it is lost when monsters break into the inn, which ends it
// early; the three defenses are a damage trap, a slowing ward and a barrier that blocks a path; the defenses
// unlock on day 5; villagers shelter in the inn and can die. Everything else here is a placeholder: the hours, the
// inn's health, what a knockout does that night, the reward, what losing costs (see DEFENSE and data/wards.ts,
// data/waves.ts).
//
// How it fits the rest: a defense lands effects through landEffect like a spell. A raised barrier and the inn's
// door are actors on the town's side (kind 'obstacle'), so a monster hurts them with the same strike it uses on
// the mage and the effect pipeline, hit feel and health bars need nothing new. Monsters of the night are ordinary
// monsters whose Brain says `march`: with nobody to fight they ask marchOn() where to walk, which reads a flow
// field over the town (every walkable half-tile's distance to the inn's door, counting a barrier as a long detour).
//
// The parts live in defense/: state.ts (numbers, saved state, readers), placing.ts (making, placing, lifting, a
// barrier rising), field.ts (the flow field and marchOn), moat.ts (earth on a frost ward's ground making mud) and
// night.ts (the bell, the waves, winning and losing).
// This file is the step that ties them together. The scenes and dev tools import from here; inside the rules only
// world.ts does, and other systems import the part they read (mostly state.ts), since this file reaches the
// villagers, the monsters and the clock through night.ts and an import back would close a loop.
import { alive } from './actors';
import { heldItem } from './bag';
import { itemRow } from './data/items';
import { wardRow } from './data/wards';
import { landEffect } from './effects';
import type { GameEvent } from './events';
import { actorsHere } from './here';
import { isDown } from './hitFeel';
import type { Intent } from './intent';
import { grant, unlocked } from './progress';
import type { World } from './world';
import { beginNight, stepNight, stepShelter } from './defense/night';
import { lift, make, packUp, place, stepBroken } from './defense/placing';
import { areaOfPlaced, DEFENSE, DEFENSES_UNLOCK, nightAhead, placedHere, TOWN, type Omen } from './defense/state';
import { nightNumber } from './calendar';
import { mudOf, stepMoats } from './defense/moat';

export { crosses, distToInn, marchOn, raidWays, WAY_STEP, wayToInn, type RaidWay } from './defense/field';
export { MOAT, mudOf, muddies } from './defense/moat';
export { liftable, makeRefusal, packUp, pickUpDefense, placeRefusal, placeSpot } from './defense/placing';
export {
  areaOfPlaced, DEFENSE, DEFENSES_UNLOCK, INN_DOOR, placedHere, risesNow, TOWN, wardsHere, bossActor, clockHeld, feetDist, feetOf, fighting, INN_SHIELD, innHealth, innShield, isBarrier, isDefenseActor, minutesToNight, shieldAhead, shieldHealth, newDefense, nightAhead, nightOn, sheltering,
  type DefenseState, type Night, type Placed,
} from './defense/state';

/** Called once per step by stepWorld, before the villagers and the monsters move. */
export function stepDefense(world: World, intent: Intent, events: GameEvent[]): void {
  const d = world.defense, t = world.time;
  if (t.day >= DEFENSE.unlockDay && !unlocked(world, DEFENSES_UNLOCK)) unlock(world, events);
  const act = intent.act;
  if (act?.kind === 'make') make(world, events, act.ward);
  else if (act?.kind === 'place') place(world, events, act.ward);
  else if (act?.kind === 'lift') lift(world, events);
  // the action key with a defense in hand sets it down
  const held = heldItem(world);
  if (intent.cast && !act && held && itemRow(held)?.hold === 'place') place(world, events, held);

  if (nightAhead(world) && !d.night) {
    stepOmens(world, events);
    if (t.minutes >= DEFENSE.start) beginNight(world, events);
    else if (t.minutes >= DEFENSE.bell) stepShelter(world, events);
  }
  // the mine keeps none for a floor he has left, and the town none once it is safe for good: they are back in his pack
  for (const area of new Set(d.placed.map(areaOfPlaced))) if (area === TOWN ? d.over && !d.night : area !== world.mage.area) packUp(world, area);
  stepBroken(world, events);
  stepPlaced(world, events);
  stepMoats(world, events);
  if (d.night) stepNight(world, events, d.night);
  d.wasDown = isDown(world);
}

/** Day 5: the defenses can be placed. */
function unlock(world: World, events: GameEvent[]): void {
  grant(world, events, { unlock: DEFENSES_UNLOCK });
  events.push({ type: 'defenses-unlocked' });
}

/**
 * Traps and wards do their work on any monster where they stand, on any day, while the mage is there. A ward only spends its light on monsters
 * that are up to something: one dozing where it lives (the three by the forest road, by day) does not wake it.
 */
function stepPlaced(world: World, events: GameEvent[]): void {
  const d = world.defense, brains = world.monsters.brains;
  const all = actorsHere(world).filter(a => a.kind === 'monster' && a.team === 'wild' && alive(a));
  const awake = all.filter(a => a.state !== 'idle' || brains[a.id]?.march);
  for (const p of placedHere(world).reverse()) {
    const row = wardRow(p.ward);
    if (!row || row.kind === 'barrier') continue;
    if (p.cd > 0) { p.cd--; continue; }
    const monsters = row.kind === 'ward' ? awake : all;
    if (!monsters.some(a => alive(a) && Math.hypot(a.x - p.x, a.y - p.y) <= row.radius)) continue;
    const reach = row.burst ?? row.radius;
    for (const a of monsters) {
      if (!alive(a) || Math.hypot(a.x - p.x, a.y - p.y) > reach) continue;
      // a ward whose ground is mud leaves its water's state to the mud: its pulse still slows, but neither wets nor washes
      for (const fx of row.effects) landEffect(world, events, mudOf(p) > 0 ? { ...fx, react: false } : fx, { id: p.id, team: 'town' }, { kind: 'actor', id: a.id }, a.x, a.y);
    }
    p.charges--; p.cd = row.every;
    events.push({ type: 'defense-fired', id: p.id, ward: row.id, x: p.x, y: p.y, left: p.charges });
    if (p.charges <= 0) {
      d.placed.splice(d.placed.indexOf(p), 1);
      events.push({ type: 'defense-spent', id: p.id, ward: row.id, x: p.x, y: p.y });
    }
  }
}

/**
 * The signs of the night, on its day: each is reported once, when its moment comes. The morning's as the day
 * begins; the scout's the first time the mage stands in the town before the bell (not while a villager is talking
 * him through the story); dusk's once the bell has rung and he is in town.
 */
function stepOmens(world: World, events: GameEvent[]): void {
  const d = world.defense, t = world.time, here = world.mage.area === TOWN;
  if (d.omens.day !== t.day) d.omens = { day: t.day, shown: [] };
  const show = (omen: Omen): void => {
    if (d.omens.shown.includes(omen)) return;
    d.omens.shown.push(omen);
    events.push({ type: 'night-omen', day: t.day, night: nightNumber(t.day), omen });
  };
  if (!d.omens.shown.includes('morning')) show('morning');
  else if (t.minutes >= DEFENSE.bell) { if (here && d.bellDay === t.day) show('dusk'); }
  else if (here && world.mage.hp > 0) show('scout');
}
