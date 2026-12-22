// The weather. Each day has one sky (data/skies.ts), from the morning until the mage is asleep. Tomorrow's is known a
// day ahead: it comes by itself, drawn when the day begins, unless the mage has charged his stormglass. The
// stormglass is a tower upgrade (data/upgrades.ts) that stands on the tower's top floor: spells cast into it leave their
// elements in the glass, and what the glass holds as the day ends is the next day's sky.
//
// What the skies do. Rain waters every plot, soaks whoever is out in it, puts fires out and takes the bite from fire
// spells. Fog shortens how far everyone sees (sky.ts, `sightShare`), slows raiders on their way in, waters the
// redcaps, and lets a spell hit a monster that has not seen the mage harder. A thunderstorm rains, blows (land.ts takes its wind), drops lightning
// where the ground was marked a moment before, on monsters and mage alike, and lifts the tide (areas/sea.ts); by
// morning the sea has left things on the beach.
//
// The weather keeps dice of its own, so a clear day rolls the World's own dice exactly as a world with no weather would.
// Reading the weather is sky.ts; this file changes it. stepWeather runs after the spells and before the ground and the
// monsters, so what it lands on anyone is read in the same step.
import { alive, type Actor } from './actors';
import { areaH, areaW, canStand, TILE } from './area';
import { areaOf } from './areas';
import { HIGH_LEVEL, TIDE_AREA } from './areas/sea';
import { FIRST_DEFENSE_DAY } from './calendar';
import { GLASS_ELEMENTS, SKIES, skyOf, WEATHER, type GlassElement, type SkyId } from './data/skies';
import { nightOn } from './defense/state';
import { PIECE_FEET, SETTLE } from './drops';
import { landEffect, type Tag } from './effects';
import { eventsOf, type GameEvent } from './events';
import { actorsHere, areaHere, stateHere } from './here';
import { landCell, landIn, light, wet } from './land';
import { LAND_AREAS } from './data/land';
import { newRng, pick, rand, randInt, type Rng } from './rng';
import { forecast, raining, skyHere } from './sky';
import { propStateOf, soak } from './states';
import type { World } from './world';

/** A bolt of lightning on its way: the ground is marked until `t` runs out. */
export interface Bolt { x: number; y: number; t: number }

export interface WeatherState {
  /** Today's sky. */
  today: SkyId;
  /** The sky coming tomorrow by itself (sky.ts, `forecast`, is what will really come). */
  coming: SkyId;
  /** The elements in the stormglass, in the order they went in. */
  glass: GlassElement[];
  /** The day `today` is for. */
  day: number;
  /** Weather comes by itself. A plain world has none: every day is clear but for what the stormglass makes. */
  natural: boolean;
  rng: Rng;
  /** Steps until the next bolt is marked, and the marked ones, all in the mage's area. */
  nextBolt: number;
  bolts: Bolt[];
  /** The area those bolts are in: they are gone when he leaves it. */
  area: string;
  /** A storm blew itself out last night, and the sea has yet to leave what it carried on the beach. */
  washing: boolean;
}

export const newWeather = (seed = 1): WeatherState => ({
  today: 'clear', coming: 'clear', glass: [], day: 1, natural: false, rng: newRng(seed ^ 0x5ea50),
  nextBolt: WEATHER.boltMin, bolts: [], area: '', washing: false,
});

/** The upgrade that is the stormglass, and its prop on the tower's top floor. */
export const STORMGLASS = 'stormglass';
/** Who the lightning comes from: nobody. It strikes a monster as the town's and the mage as the wild's. */
export const SKY_SOURCE = 'sky';

/** The sky that comes by itself on a day. The opening days are clear, and the first raid is spared a thunderstorm. */
function draw(world: World, day: number): SkyId {
  const w = world.weather;
  if (!w.natural || day <= WEATHER.calmDays) return 'clear';
  let at = rand(w.rng) * SKIES.reduce((n, s) => n + s.weight, 0);
  const id = SKIES.find(s => (at -= s.weight) < 0)?.id ?? 'clear';
  return id === 'storm' && day === FIRST_DEFENSE_DAY ? 'rain' : id;
}

/** A new day: the sky that was coming is here, the glass is empty again, and the next day's is drawn. */
function turn(world: World): void {
  const w = world.weather;
  w.washing = w.today === 'storm';
  w.today = forecast(world);
  w.day = world.time.day;
  w.glass = [];
  w.coming = draw(world, w.day + 1);
}

/** What the mage's spells that landed on the stormglass this step leave in it. Earth (and the healing made of it) settles it empty. */
function charge(world: World, events: GameEvent[]): void {
  const w = world.weather, tags = new Set<Tag>();
  let at: { x: number; y: number } | null = null;
  for (const e of eventsOf(events, 'effect-landed')) {
    if (e.source !== world.mage.id || e.target.kind !== 'prop' || e.target.id !== STORMGLASS) continue;
    tags.add(e.effect.tag);
    at = areaHere(world).props.find(p => p.id === STORMGLASS) ?? null;
  }
  if (!at) return;
  if (tags.has('earth') || tags.has('heal')) {
    if (w.glass.length) events.push({ type: 'glass-emptied', x: at.x, y: at.y });
    w.glass = [];
    return;
  }
  const into = GLASS_ELEMENTS.filter(g => tags.has(g));
  if (!into.length) return;
  const was = skyOf(w.glass);
  for (const g of into) if (!w.glass.includes(g)) w.glass.push(g);
  events.push({ type: 'glass-charged', x: at.x, y: at.y, with: into, was, sky: skyOf(w.glass) ?? 'clear' });
}

/** The rain (or the fog) on the garden, wherever the mage is. Not before the garden has had its own morning (garden.ts). */
function water(world: World): void {
  const sky = world.weather.today, g = world.garden;
  if (sky === 'clear' || g.day !== world.time.day) return;
  for (const plot of Object.values(g.plots)) if (sky !== 'fog' || plot.crop === 'shroom') plot.watered = true;
}

/** What rain does every so often to whoever and whatever is out in it where the mage is. Villagers keep dry under their hoods. */
function pour(world: World, events: GameEvent[]): void {
  const m = world.mage, by = { id: m.id, team: m.team };
  for (const a of actorsHere(world)) if (a.kind !== 'villager') soak(world, events, a);
  for (const p of areaHere(world).props) {
    if (p.drinks === true || (p.catches && propStateOf(world, m.area, p.id) === 'burning')) landEffect(world, events, { tag: 'water' }, by, { kind: 'prop', id: p.id }, p.x, p.y);
  }
}

/** The rain on grass that burns or has burned: fires go out cell by cell, and flowers come up in the ash. */
function dampen(world: World, events: GameEvent[]): void {
  const w = world.weather, id = world.mage.area, land = landIn(world, id);
  if (!land || !LAND_AREAS.some(a => a === id)) return;
  const douse = w.today === 'storm' ? WEATHER.stormDouse : WEATHER.douse;
  for (const key of Object.keys(land.fire)) if (rand(w.rng) < douse) wet(world, events, id, Number(key));
  for (const key of Object.keys(land.ash)) if (land.bloom[key] === undefined && rand(w.rng) < WEATHER.bloom) wet(world, events, id, Number(key));
}

/** Where the next bolt will come down: often on a monster not far off, or else somewhere round the mage. */
function aimBolt(world: World): { x: number; y: number } {
  const w = world.weather, m = world.mage, area = areaHere(world);
  const near = stateHere(world).actors.filter(a => a.kind === 'monster' && alive(a) && Math.hypot(a.x - m.x, a.y - m.y) <= WEATHER.boltFar * 1.4);
  if (near.length && rand(w.rng) < WEATHER.drawn) { const a = pick(w.rng, near); return { x: Math.round(a.x), y: Math.round(a.y) }; }
  const turn = rand(w.rng) * Math.PI * 2, d = WEATHER.boltNear + rand(w.rng) * (WEATHER.boltFar - WEATHER.boltNear);
  const clamp = (v: number, top: number): number => Math.round(Math.max(TILE, Math.min(top - TILE, v)));
  return { x: clamp(m.x + Math.cos(turn) * d, areaW(area)), y: clamp(m.y + Math.sin(turn) * d, areaH(area)) };
}

/** A bolt lands: monsters and the mage within its circle are struck, and dry grass under it catches fire. */
function strike(world: World, events: GameEvent[], b: Bolt): void {
  let hit = 0;
  for (const a of [...actorsHere(world)]) {
    if ((a.kind !== 'monster' && a.kind !== 'mage') || !alive(a) || Math.hypot(a.x - b.x, a.y - b.y) > WEATHER.strike) continue;
    const damage = a.kind === 'mage' ? WEATHER.boltMage : WEATHER.boltMonster;
    // it finds its way into a closed shell
    landEffect(world, events, { tag: 'force', damage, seeps: true }, { id: SKY_SOURCE, team: a.team === 'town' ? 'wild' : 'town' }, { kind: 'actor', id: a.id }, a.x, a.y);
    hit++;
  }
  const id = world.mage.area;
  if (LAND_AREAS.some(a => a === id)) for (const [dx, dy] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]] as const) light(world, events, id, landCell(areaOf(id), b.x + dx, b.y + dy), true);
  events.push({ type: 'bolt-struck', x: b.x, y: b.y, hit });
}

/** The lightning where the mage is: a spot marked every few seconds, and struck once its time is up. */
function thunder(world: World, events: GameEvent[]): void {
  const w = world.weather;
  if (skyHere(world) !== 'storm') { if (w.bolts.length) w.bolts = []; return; }
  if (w.area !== world.mage.area) { w.area = world.mage.area; w.bolts = []; w.nextBolt = WEATHER.boltMin; }
  for (const b of w.bolts) if (--b.t <= 0) strike(world, events, b);
  w.bolts = w.bolts.filter(b => b.t > 0);
  if (--w.nextBolt > 0) return;
  const [least, most] = nightOn(world) ? [WEATHER.raidMin, WEATHER.raidMax] : [WEATHER.boltMin, WEATHER.boltMax];
  w.nextBolt = least + randInt(w.rng, most - least);
  const at = aimBolt(world);
  w.bolts.push({ ...at, t: WEATHER.warn });
  events.push({ type: 'bolt-marked', ...at, steps: WEATHER.warn });
}

/** What a storm's sea leaves on the beach: pieces lying on the sand its waves reached. */
function washUp(world: World): void {
  const w = world.weather, beach = areaOf(TIDE_AREA), sand: Array<{ x: number; y: number }> = [];
  for (let ty = 1; ty < beach.rows; ty++) for (let tx = 1; tx < beach.cols; tx++) {
    const h = beach.sea?.[ty * (beach.cols + 1) + tx] ?? 0, at = { x: tx * TILE, y: ty * TILE };
    if (h > 1 && h < HIGH_LEVEL + WEATHER.surge && canStand(beach, at.x, at.y, PIECE_FEET)) sand.push(at);
  }
  for (const { item, count } of WEATHER.washed) for (let i = 0; i < count && sand.length; i++) {
    const [at] = sand.splice(randInt(w.rng, sand.length), 1);
    if (at) world.drops.list.push({ id: world.drops.next++, area: TIDE_AREA, item, count: 1, ...at, h: 0, vx: 0, vy: 0, vh: 0, t: SETTLE, bounces: 1, flying: 0 });
  }
}

/** Called once per step by stepWorld, after the spells and their states, before the ground, the tide and the monsters. */
export function stepWeather(world: World, events: GameEvent[]): void {
  const w = world.weather;
  if (world.time.day !== w.day) turn(world);
  // yesterday's drops are swept on the step the day starts (drops.ts), so the sea's gifts wait for the next one
  else if (w.washing) { w.washing = false; washUp(world); }
  charge(world, events);
  const beat = world.step % WEATHER.soak === 0;
  if (beat) water(world);
  if (raining(world)) {
    if (beat) pour(world, events);
    dampen(world, events);
  }
  thunder(world, events);
}

/** Whether lightning is about to land on an actor: the dev bot steps out of the way. */
export const underBolt = (world: World, a: Pick<Actor, 'x' | 'y'>): boolean => world.weather.bolts.some(b => Math.hypot(a.x - b.x, a.y - b.y) <= WEATHER.strike + 6);
