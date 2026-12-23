// The way down to the mage queen. Once the light burns on the tower's spire it reaches the last mage's seal in the mine, and the mage
// opens it when he likes: the old stair lies open from then on, in the mine and on the mountain. Under it are four rooms, one after
// another (rooms.ts). In her camp he finishes the spell she left half done, through the trail's own rules (features/trail/), and
// the slab goes up. In the four stones' room each trial gives way to a spell of one shape, whatever it is made of. In
// the gallery he fights three waves, each weak to the element the stones by the door show. What has given way stays that way; a
// fight he leaves or loses begins again.
import { SEAL_USE, SLATE_USE, GALLERY_XP, REST, TRIAL_XP, WANTS, WAVES, type Trial } from './tables';
import { campDoor, CAMP, CROWD_MIDDLE, crowdDoor, FIGHT_LINE, GALLERY, galleryDoor, HALL, ROOMS, SMALL_STONES, STONES_ROOM, TRIAL_AT, trialOf, WAVE_SPOTS } from './rooms';
import { campOpen, isSolved, wayShines } from './reading';
import { alive } from '../../../game/actors';
import { spellRow } from '../../../game/data/spells';
import { eventsOf, type GameEvent } from '../../../game/events';
import { areaHere, stateIn } from '../../../game/here';
import { isDown } from '../../../game/hitFeel';
import { removeMonsters, spawnMonster } from '../../../game/monsters';
import { grant } from '../../../game/progress';
import { learnShape } from '../../../game/runes';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';

/** The seal under the light, and the slate in the camp, which shows how she drew a Wall. */
function useThings(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'interact')) {
    if (e.target.kind !== 'prop') continue;
    const id = e.target.id, p = areaHere(world).props.find(q => q.id === id);
    if (!p) continue;
    if (e.use === SEAL_USE && wayShines(world)) { world.descent.open = true; events.push({ type: 'way-opened', x: p.x, y: p.y }); }
    else if (e.use === SLATE_USE) learnShape(world, events, 'wall', 'stone');
  }
}

/** What the mage's own spells landed on this step in the four stones' room: each trial's props that were reached, and the last spell that did. */
function landed(world: World, events: readonly GameEvent[]): Map<Trial, { cast: string; props: Set<string> }> {
  const me = world.mage.id, out = new Map<Trial, { cast: string; props: Set<string> }>();
  let cast: string | null = null;
  for (const e of events) {
    // a spray, a ring or a wall lands as it is cast; a bolt lands where it bursts
    if (e.type === 'spell-cast') cast = e.actor === me ? e.spell : null;
    else if (e.type === 'shot-burst') cast = e.spell;
    else if (e.type === 'effect-landed' && e.source === me && e.target.kind === 'prop' && cast !== null) {
      const trial = trialOf(e.target.id);
      if (!trial) continue;
      const had = out.get(trial);
      if (had?.cast === cast) had.props.add(e.target.id);
      else out.set(trial, { cast, props: new Set([e.target.id]) });
    }
  }
  return out;
}

function stepTrials(world: World, events: GameEvent[]): void {
  for (const [trial, { cast, props }] of landed(world, events)) {
    if (isSolved(world, trial)) continue;
    const at = TRIAL_AT[trial];
    if (spellRow(cast).shape.kind !== WANTS[trial]) { events.push({ type: 'trial-struck', trial, cast, ...at }); continue; }
    if (trial === 'crowd' && props.size < SMALL_STONES.length) {
      events.push({ type: 'stones-rang', at: SMALL_STONES.flatMap((s, i) => (props.has(`crowd:${i}`) ? [{ x: CROWD_MIDDLE.x + s.x, y: CROWD_MIDDLE.y + s.y }] : [])), ...at });
      continue;
    }
    world.descent.solved.push(trial);
    events.push({ type: 'trial-solved', trial, ...at });
    if (trial === 'crowd') events.push({ type: 'slab-opened', ...crowdDoor });
    grant(world, events, { xp: TRIAL_XP });
  }
}

/** The fight is off, and what was left of it with it. */
function endFight(world: World): void {
  for (const a of removeMonsters(world, GALLERY, () => true)) delete world.states.actors[a.id];
  world.descent.wave = 0; world.descent.rest = 0;
}

/** The stones by the door light with what the next wave is weak to, and it comes a moment later. */
function nextWave(world: World, events: GameEvent[]): void {
  const d = world.descent, wave = WAVES[d.wave];
  if (!wave) return;
  d.wave++; d.rest = REST;
  events.push({ type: 'wave-near', wave: d.wave, element: wave.element });
}

function stepGallery(world: World, events: GameEvent[]): void {
  const d = world.descent, m = world.mage;
  if (d.wave > 0 && (m.area !== GALLERY || isDown(world))) { endFight(world); return; }
  if (m.area !== GALLERY || d.won || world.monsters.calm) return;
  if (d.wave === 0) {
    if (m.y < FIGHT_LINE && !isDown(world)) nextWave(world, events);
    return;
  }
  if (d.rest > 0) {
    if (--d.rest > 0) return;
    const wave = WAVES[d.wave - 1];
    if (!wave) return;
    const at = WAVE_SPOTS.slice(0, wave.monsters.length);
    wave.monsters.forEach((row, i) => { const spot = at[i]; if (spot) spawnMonster(world, GALLERY, row, `gallery:${d.wave}:${i}`, spot.x, spot.y); });
    events.push({ type: 'wave-came', wave: d.wave, element: wave.element, at: at.map(p => ({ ...p })) });
    return;
  }
  const foes = stateIn(world, GALLERY).actors.filter(a => a.kind === 'monster' && alive(a));
  // they have no place of their own to go back to: whoever has not seen him yet comes to where he is
  for (const a of foes) { const b = world.monsters.brains[a.id]; if (b) b.home = { x: m.x, y: m.y }; }
  if (foes.length) return;
  if (d.wave < WAVES.length) { nextWave(world, events); return; }
  d.won = true; d.wave = 0;
  events.push({ type: 'slab-opened', ...galleryDoor });
  grant(world, events, { xp: GALLERY_XP });
}

function stepDescent(world: World, events: GameEvent[]): void {
  const area = world.mage.area;
  if (!(area in ROOMS) && area !== HALL) world.descent.below = false;
  if (!world.descent.told && area !== 'hill' && wayShines(world)) { world.descent.told = true; events.push({ type: 'way-shines' }); }
  if (area === 'mine' || area === CAMP) useThings(world, events);
  // the trail's step has just had its turn: her spell is finished
  if (area === CAMP && campOpen(world) && eventsOf(events, 'echo-answered').length) events.push({ type: 'slab-opened', ...campDoor });
  if (area === STONES_ROOM) stepTrials(world, events);
  stepGallery(world, events);
}

export const descentRules: FeatureRules = {
  step: stepDescent,
  // the stair comes out in the camp, and so does the way back from the room after it
  arrive: (world, exit) => { if (exit.to === CAMP) world.descent.below = true; return null; },
};
