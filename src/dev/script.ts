// A tiny script language for driving the game by hand, used by every verification tool: Node tests
// (play), `npm run sim` (scripts/sim.ts), and the browser hook that `npm run drive` talks to (dev/hook.ts).
// Pure: it imports only the rules, so it runs in Node.
//
// Every command is one row of COMMANDS below: its name, the words it takes, what it does, and the code that
// turns it into steps or an edit. A press is one step with a key down, as the keyboard would send it; an edit
// writes to the World between steps, which no key can do. Commands are separated by ; or new lines. 60 steps
// are one second.
import { MINE } from '../game/areas/mine';
import { enterFloor } from '../game/mine';
import { DIRS, vecOf, type Dir } from '../game/actors';
import { TILE } from '../game/area';
import { AREAS } from '../game/areas';
import { monsterRow } from '../game/data/monsters';
import { isShapeId, SHAPE_IDS, spellRow, type ShapeId } from '../game/data/spells';
import type { GameEvent } from '../game/events';
import { dropFlights } from '../game/flights';
import { IDLE, type Intent } from '../game/intent';
import { DAY_END, DAY_START } from '../game/calendar';
import { addItem, HOME } from '../game/bag';
import { dropsIn } from '../game/drops';
import { itemRow } from '../game/data/items';
import { requestRow } from '../game/data/requests';
import { noteDeed, openRequest, setPropStage } from '../game/requests';
import { spawnMonster } from '../game/monsters';
import { giveHint } from '../game/runes';
import { stepWorld, type World } from '../game/world';
import { HOMES, NEWCOMERS, WILDS } from '../game/data/growth';
import { beginTown } from '../game/growth';

export type Op =
  | { kind: 'steps'; n: number; intent: Intent }
  | { kind: 'edit'; run: (world: World) => void };

const SHORT: Record<string, Dir> = {
  n: 'north', ne: 'north-east', e: 'east', se: 'south-east', s: 'south', sw: 'south-west', w: 'west', nw: 'north-west',
  up: 'north', down: 'south', left: 'west', right: 'east',
};

function dir(word: string | undefined, line: string): Dir {
  const d = SHORT[word ?? ''] ?? DIRS.find(x => x === word);
  if (!d) throw new Error(`"${line}": "${word}" is not a direction`);
  return d;
}

function num(word: string | undefined, line: string): number {
  const n = Number(word);
  if (word === undefined || !Number.isFinite(n)) throw new Error(`"${line}": expected a number, got "${word}"`);
  return n;
}

/** A request's id, or an error naming the command. */
function request(word: string | undefined, line: string): string {
  const id = word ?? '';
  if (!requestRow(id)) throw new Error(`"${line}": "${id}" is not a request`);
  return id;
}

/** A shape's id, or an error naming the command. */
function shape(word: string | undefined, line: string): ShapeId {
  const id = word ?? '';
  if (!isShapeId(id)) throw new Error(`"${line}": expected a shape (${SHAPE_IDS.join(', ')})`);
  return id;
}

/** A command as written: the first three words after its name, every word of it (the name is `words[0]`), and the whole of it for error messages. */
interface Said { a: string | undefined; b: string | undefined; c: string | undefined; words: readonly string[]; line: string }
/** What a command adds to the script. */
interface Out {
  /** Hold an intent for n steps. */
  steps(n: number, intent: Intent): void;
  /** One step with these keys down. */
  press(intent: Partial<Intent>): void;
  /** Write to the World between steps. */
  edit(run: (world: World) => void): void;
}
interface Command {
  /** The words it takes after its name. */
  takes: string;
  does: string;
  run(said: Said, out: Out): void;
}

/** The script language: every command by name. */
export const COMMANDS: Readonly<Record<string, Command>> = {
  walk: { takes: '<dir> <steps>', does: 'hold a direction (n, ne, e, se, s, sw, w, nw, or north, up, left ...)', run: ({ a, b, line }, out) => {
    const v = vecOf(dir(a, line));
    out.steps(num(b, line), { ...IDLE, x: Math.sign(v.x), y: Math.sign(v.y) });
  } },
  wait: { takes: '<steps>', does: 'let time pass', run: ({ a, line }, out) => { out.steps(num(a, line), { ...IDLE }); } },
  cast: { takes: '[shape]', does: 'press cast; with a shape, press it and cast in the same step, as a flick of the touch cast button does', run: ({ a, line }, out) => {
    out.press(a !== undefined ? { cast: true, shape: shape(a, line) } : { cast: true });
  } },
  dodge: { takes: '', does: 'press dodge (the dodge step)', run: (_, out) => { out.press({ dodge: true }); } },
  lock: { takes: '', does: 'press aim lock (locks onto a foe, or lets go)', run: (_, out) => { out.press({ lock: true }); } },
  rune: { takes: '<n>', does: 'press rune key n (1 to 4)', run: ({ a, line }, out) => { out.press({ rune: num(a, line) - 1 }); } },
  shape: { takes: '<shape>', does: 'press a shape key (bolt, spray, ring or wall)', run: ({ a, line }, out) => { out.press({ shape: shape(a, line) }); } },
  interact: { takes: '', does: 'press interact', run: (_, out) => { out.press({ interact: true }); } },
  clear: { takes: '', does: 'press clear: the runes pressed so far are dropped', run: (_, out) => { out.press({ clear: true }); } },
  sleep: { takes: '', does: 'go to bed (only works next to the bed; no question asked)', run: (_, out) => { out.press({ sleep: true }); } },
  clock: { takes: '<h:mm>', does: 'set the clock, 24-hour; 0:00 to 0:59 is after midnight (an edit)', run: ({ a, line }, out) => {
    const [h, m] = (a ?? '').split(':').map(Number);
    if (h === undefined || !Number.isInteger(h) || !Number.isInteger(m ?? 0) || h < 0 || h > 23 || (m ?? 0) < 0 || (m ?? 0) > 59) throw new Error(`"${line}": expected a time like 23:30`);
    const minutes = h * 60 + (m ?? 0) + (h * 60 < DAY_START ? 24 * 60 : 0);
    if (minutes >= DAY_END) throw new Error(`"${line}": the day ends at 1:00`);
    out.edit(w => { w.time.minutes = minutes; w.time.tick = 0; });
  } },
  face: { takes: '<dir>', does: 'turn the mage without moving (an edit)', run: ({ a, line }, out) => { const d = dir(a, line); out.edit(w => { w.mage.dir = d; }); } },
  tp: { takes: '<tx> <ty>', does: 'put the mage at a tile position, fractions allowed (an edit)', run: ({ a, b, line }, out) => {
    const x = num(a, line) * TILE, y = num(b, line) * TILE;
    out.edit(w => { w.mage.x = x; w.mage.y = y; });
  } },
  set: { takes: '<path> <value>', does: 'write a number into the World, such as `set time.minutes 1080` (an edit)', run: ({ a, b, line }, out) => {
    const keys = (a ?? '').split('.'), value = num(b, line);
    out.edit(w => {
      // any object or list on the way: a list's items are read by their number, as a field
      const box = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
      let at: unknown = w;
      for (const k of keys.slice(0, -1)) at = box(at) ? at[k] : undefined;
      const last = keys[keys.length - 1] ?? '';
      if (!box(at) || typeof at[last] !== 'number') throw new Error(`"${line}": "${a}" is not a number in the World`);
      at[last] = value;
    });
  } },
  area: { takes: '<id>', does: 'put the mage where an area starts him (an edit, not a walk through an exit); `area mine` is floor 1', run: ({ a, line }, out) => {
    const area = AREAS[a ?? ''];
    if (!area) throw new Error(`"${line}": "${a}" is not an area (${Object.keys(AREAS).join(', ')})`);
    // the mine is a fresh floor each time: `area mine` goes down to its first floor, as the mouth does
    if (area.id === MINE) out.edit(w => intoMine(w, 1));
    else out.edit(w => { w.mage.area = area.id; w.mage.x = area.start.x; w.mage.y = area.start.y; dropFlights(w); });
  } },
  floor: { takes: '<n>', does: 'put the mage at the ladder of a fresh floor n of the mine (an edit, as the mouth or lift would)', run: ({ a, line }, out) => {
    const n = Math.max(1, Math.round(num(a, line)));
    out.edit(w => intoMine(w, n));
  } },
  day: { takes: '<n>', does: 'move the calendar on n days (an edit: nothing else a night does happens)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.time.day += n; }); } },
  monster: { takes: '<row> <tx> <ty>', does: 'stand a monster at a tile position, as `dev:1`, `dev:2` ... (an edit; no monster lives in town by day)', run: ({ a, b, c, line }, out) => {
    const row = monsterRow(a ?? '').id, x = num(b, line) * TILE, y = num(c, line) * TILE;
    out.edit(w => {
      let n = 1;
      while (w.monsters.brains[`dev:${n}`]) n++;
      spawnMonster(w, w.mage.area, row, `dev:${n}`, x, y);
    });
  } },
  calm: { takes: '[off]', does: 'monsters stand still and ignore everyone from here on; `calm off` wakes them (an edit)', run: ({ a }, out) => { const on = a !== 'off'; out.edit(w => { w.monsters.calm = on; }); } },
  mana: { takes: '<n>', does: "set the mage's mana (an edit)", run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.mage.mana = Math.max(0, Math.min(w.mage.maxMana, n)); }); } },
  pickup: { takes: '', does: "every piece lying in the mage's area goes into the bag at once, as if he had walked to each (an edit)", run: (_, out) => { out.edit(pickUpAll); } },
  xp: { takes: '<n>', does: 'add XP (an edit; a rune unlocked by XP opens on the next step)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.progress.xp += n; }); } },
  hint: { takes: '<spell>', does: 'give the mage the hint for a spell, as a villager would (an edit)', run: ({ a }, out) => { const id = a ?? ''; spellRow(id); out.edit(w => { giveHint(w, [], id); }); } },
  gold: { takes: '<n>', does: 'add gold (an edit)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.progress.gold = Math.max(0, w.progress.gold + n); }); } },
  give: { takes: '<item> [n]', does: 'put items in the bag (an edit)', run: ({ a, b, line }, out) => {
    const id = a ?? '', n = b === undefined ? 1 : num(b, line);
    if (!itemRow(id)) throw new Error(`"${line}": "${id}" is not an item`);
    out.edit(w => { addItem(w.bag, id, n); });
  } },
  pass: { takes: '<minutes>', does: 'move the clock on that many game minutes (an edit: a brew finishes on the next step)', run: ({ a, line }, out) => { const n = num(a, line); out.edit(w => { w.time.minutes += n; }); } },
  buy: { takes: '<item>', does: 'ask the store for one trade, as its screen does (only works at the stall)', run: ({ a }, out) => { out.press({ act: { kind: 'buy', item: a ?? '' } }); } },
  sell: { takes: '<item>', does: 'the other way: sell one to the store', run: ({ a }, out) => { out.press({ act: { kind: 'sell', item: a ?? '' } }); } },
  repair: { takes: '[id]', does: "ask for a tower repair, as the bench's screen does (only works at the bench; default `bench`)", run: ({ a }, out) => { out.press({ act: { kind: 'repair', repair: a ?? 'bench' } }); } },
  order: { takes: '<upgrade>', does: "order a tower upgrade at the smith's book", run: ({ a }, out) => { out.press({ act: { kind: 'order', upgrade: a ?? '' } }); } },
  learn: { takes: '<skill>', does: "ask to learn a skill, as the grimoire's Skills page does", run: ({ a }, out) => { out.press({ act: { kind: 'learn', skill: a ?? '' } }); } },
  upgrade: { takes: '<id>', does: 'have a tower upgrade built on the next step (an edit)', run: ({ a }, out) => { const id = a ?? ''; out.edit(w => { w.tower.upgrades.order = { id, day: w.time.day - 1 }; }); } },
  brew: { takes: '<recipe>', does: 'ask the bench to start a brew', run: ({ a }, out) => { out.press({ act: { kind: 'brew', recipe: a ?? '' } }); } },
  collect: { takes: '', does: 'take the finished potion from the bench', run: (_, out) => { out.press({ act: { kind: 'collect' } }); } },
  move: { takes: '<prop> <x> <y> [face]', does: "stand a piece of the tower room's furniture at a spot in map pixels (brought onto the room's grid), without floating it there", run: ({ a, b, c, words }, out) => {
    const face = words[4];
    out.press({ act: { kind: 'move', prop: a ?? '', x: Number(b), y: Number(c), ...(face ? { face } : {}) } });
  } },
  tidy: { takes: '', does: "put every piece of the tower room's furniture back", run: (_, out) => { out.press({ act: { kind: 'tidy' } }); } },
  use: { takes: '<item>', does: 'eat or drink an item from the bag, as the bag screen does', run: ({ a }, out) => { out.press({ act: { kind: 'use', item: a ?? '' } }); } },
  quick: { takes: '<n>', does: 'press quick-item key n (1 or 2)', run: ({ a, line }, out) => { out.press({ quick: num(a, line) - 1 }); } },
  quickset: { takes: '<n> <item>', does: 'put an item in quick slot n', run: ({ a, b, line }, out) => { out.press({ act: { kind: 'quick', slot: num(a, line) - 1, item: b ?? '' } }); } },
  hold: { takes: '<slot|item>', does: 'take a hotbar slot in hand (1 to 6), or the slot holding an item (staff, trap ...)', run: ({ a, line }, out) => {
    if (/^\d+$/.test(a ?? '')) out.press({ hold: num(a, line) - 1 });
    else out.edit(w => { const i = w.bag.bar.indexOf(a ?? ''); if (i < 0) throw new Error(`"${line}": ${a} is not on the hotbar`); w.bag.held = i; });
  } },
  next: { takes: '', does: 'step along the hotbar, as the X key does', run: (_, out) => { out.press({ cycle: 1 }); } },
  last: { takes: '', does: 'step back along the hotbar, as the Z key does', run: (_, out) => { out.press({ cycle: -1 }); } },
  bar: { takes: '<item> [slot]', does: 'put food or a potion on the hotbar, or take it off; with a slot (1 to 6), put any item that can be held in that slot', run: ({ a, b, line }, out) => {
    out.press({ act: { kind: 'bar', item: a ?? '', ...(b !== undefined ? { slot: num(b, line) - 1 } : {}) } });
  } },
  make: { takes: '<ward>', does: "make a defense from its materials (trap, ward or barrier), as the bag's Craft tab does", run: ({ a }, out) => { out.press({ act: { kind: 'make', ward: a ?? '' } }); } },
  place: { takes: '<ward>', does: 'set a defense from the pack down in front of the mage, as holding it and pressing cast does', run: ({ a }, out) => { out.press({ act: { kind: 'place', ward: a ?? '' } }); } },
  lift: { takes: '', does: 'take back the nearest placed defense', run: (_, out) => { out.press({ act: { kind: 'lift' } }); } },
  name: { takes: '<text>', does: 'name the town, as the naming screen does (only works while the story asks for a name)', run: ({ line }, out) => { out.press({ act: { kind: 'name', name: line.slice(4).trim() } }); } },
  take: { takes: '<request>', does: 'take a request, as choosing its note on the board does', run: ({ a, line }, out) => { out.press({ take: request(a, line) }); } },
  track: { takes: '[request]', does: "follow a taken request in the quest tracker, as choosing it in the quest log does; no request is the story's goal", run: ({ a, line }, out) => {
    out.press({ track: a ? request(a, line) : '' });
  } },
  job: { takes: '<request>', does: 'open a request as its morning would, even a daily job the morning did not pick (an edit)', run: ({ a, line }, out) => {
    const id = request(a, line);
    out.edit(w => { openRequest(w, [], id); });
  } },
  stage: { takes: '<area> <prop> <n>', does: 'put a prop in stage n, the look a request would leave it in (an edit; 0 is its own sprite)', run: ({ a, b, c, line }, out) => {
    const area = a ?? '', prop = b ?? '', n = num(c, line);
    out.edit(w => { setPropStage(w, area, prop, n); });
  } },
  grow: { takes: '', does: "start the growing town over: four huts, the tower's hill gone wild (an edit)", run: (_, out) => { out.edit(beginTown); } },
  jobs: { takes: '<n>', does: 'the mage has n finished requests to spend on the growing town: two are a load of stone on the square (an edit)', run: ({ a, line }, out) => {
    const n = num(a, line);
    out.edit(w => { w.town.jobs = n; });
  } },
  lay: { takes: '<home>', does: "give the load of stone beside the mage to a home, as the list does", run: ({ a }, out) => { out.press({ act: { kind: 'lay', home: a ?? '' } }); } },
  build: { takes: '<building> <hut|0-3|stone>', does: 'put a home of the growing town at a stage: a hut, its stones laid with so many courses up, or finished; `bathhouse` and `waygate` belong to the newcomers (an edit)', run: ({ a, b, line }, out) => {
    const id = a ?? '', own = NEWCOMERS.find(n => n.building === id);
    if (!own && !HOMES.some(h => h.id === id)) throw new Error(`"${line}": "${id}" is not a building of the growing town`);
    const raised = b === 'hut' || b === 'stone' ? 0 : num(b, line);
    out.edit(w => {
      if (own) w.town.newcomers[own.id] = { look: b === 'stone' ? 'stone' : 'laid', raised };
      else w.town.homes[id] = { look: b === 'hut' ? 'hut' : b === 'stone' ? 'stone' : 'laid', raised };
    });
  } },
  welcome: { takes: '<sela|orrin>', does: 'say which traveller builds first, as the choice between them does', run: ({ a }, out) => { out.press({ act: { kind: 'welcome', who: a ?? '' } }); } },
  unwild: { takes: '[patch]', does: "clear a wild patch of the tower's hill, or all of them (an edit)", run: ({ a, line }, out) => {
    if (a !== undefined && !WILDS.some(p => p.id === a)) throw new Error(`"${line}": "${a}" is not a wild patch (${WILDS.map(p => p.id).join(', ')})`);
    out.edit(w => { w.town.cleared = WILDS.map(p => p.id).filter(id => a === undefined || id === a || w.town.cleared.includes(id)); });
  } },
  deed: { takes: '<name>', does: 'report a deed a request waits for, as another system would (an edit)', run: ({ a }, out) => { const id = a ?? ''; out.edit(w => { noteDeed(w, id); }); } },
};

/** Turn script text into steps and edits. Throws on anything it does not understand. */
export function parseScript(text: string): Op[] {
  const ops: Op[] = [];
  const out: Out = {
    steps: (n, intent) => { ops.push({ kind: 'steps', n, intent }); },
    press: intent => { ops.push({ kind: 'steps', n: 1, intent: { ...IDLE, ...intent } }); },
    edit: run => { ops.push({ kind: 'edit', run }); },
  };
  for (const line of text.split(/[;\n]/).map(s => s.trim()).filter(Boolean)) {
    const words = line.split(/\s+/), name = words[0] ?? '';
    const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    if (!command) throw new Error(`"${line}": unknown command (${Object.keys(COMMANDS).join(', ')})`);
    command.run({ a: words[1], b: words[2], c: words[3], words, line }, out);
  }
  return ops;
}

/** Run parsed ops. `step` advances the game one step with an intent and returns that step's events. */
export function runOps(ops: Op[], world: () => World, step: (intent: Intent) => GameEvent[]): GameEvent[] {
  const events: GameEvent[] = [];
  for (const op of ops) {
    if (op.kind === 'edit') op.run(world());
    else for (let i = 0; i < op.n; i++) events.push(...step(op.intent));
  }
  return events;
}

/** Run a script straight on a World with stepWorld (no scene). Returns every event it caused. */
export const play = (world: World, text: string): GameEvent[] => runOps(parseScript(text), () => world, intent => stepWorld(world, intent));

/** Down into the mine at floor `n`, as the mouth or the lift take him: a fresh floor, at its ladder. */
function intoMine(w: World, n: number): void {
  w.mage.area = MINE;
  const at = enterFloor(w, n, []);
  w.mage.x = at.x; w.mage.y = at.y;
  dropFlights(w);
}

/** The `pickup` edit: every piece in the mage's area is his, without the walk (the rules' own pickup is stepDrops). */
function pickUpAll(w: World): void {
  const here = dropsIn(w, w.mage.area);
  for (const d of here) {
    addItem(w.bag, d.item, d.count);
    if (w.mage.area !== HOME) w.bag.trip[d.item] = (w.bag.trip[d.item] ?? 0) + d.count;
  }
  w.drops.list = w.drops.list.filter(d => !here.includes(d));
}
