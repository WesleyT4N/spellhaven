// A tiny script language for driving the game by hand, used by every verification tool: Node tests
// (play), `npm run sim` (scripts/sim.ts), and the browser hook that `npm run drive` talks to (dev/hook.ts).
// Pure: it imports only the rules, so it runs in Node.
//
//   walk <dir> <steps>   hold a direction (n, ne, e, se, s, sw, w, nw, or north, up, left ...)
//   wait <steps>         let time pass
//   cast [shape]         press cast; with a shape, press it and cast in the same step, as a flick of the touch cast button does
//   dodge                press dodge (the dodge step)
//   lock                 press aim lock (locks onto a foe, or lets go)
//   rune <n>             press rune key n (1 to 4)
//   interact             press interact
//   clear                press clear: the runes pressed so far are dropped
//   sleep                go to bed (only works next to the bed; no question asked)
//   clock <h:mm>         set the clock, 24-hour; 0:00 to 0:59 is after midnight (an edit, not a key)
//   face <dir>           turn the mage without moving (an edit, not a key)
//   tp <tx> <ty>         put the mage at a tile position, fractions allowed (an edit, not a key)
//   calm                 monsters stand still and ignore everyone from here on; `calm off` wakes them (an edit)
//   monster <row> <tx> <ty>   stand a monster at a tile position, as `dev:1`, `dev:2` ... (an edit; no monster lives in town by day)
//   area <id>            put the mage where an area starts him (an edit, not a walk through an exit); `area mine` is floor 1
//   floor <n>            put the mage at the ladder of a fresh floor n of the mine (an edit, as the mouth or lift would)
//   day <n>              move the calendar on n days (an edit: nothing else a night does happens)
//   mana <n>             set the mage's mana (an edit)
//   xp <n>               add XP (an edit; a rune unlocked by XP opens on the next step)
//   hint <spell>         give the mage the hint for a spell, as a villager would (an edit)
//   take <request>       take a request, as choosing its note on the board does (a press, like a key)
//   track [request]      follow a taken request in the quest tracker, as choosing it in the quest log does; no request is the story's goal
//   hold <slot|item>     take a hotbar slot in hand (1 to 6), or the slot holding an item (staff, trap ...)
//   next / last          step along the hotbar, as the X and Z keys do
//   bar <item> [slot]    put food or a potion on the hotbar, or take it off; with a slot (1 to 6), put any item that can be held in that slot
//   make <ward>          make a defense from its materials (trap, ward or barrier), as the bag's Craft tab does
//   place <ward>         set a defense from the pack down in front of the mage, as holding it and pressing cast does
//   lift                 take back the nearest placed defense
//   deed <name>          report a deed a request waits for, as another system would (an edit)
//   job <request>        open a request as its morning would, even a daily job the morning did not pick (an edit)
//   stage <area> <prop> <n>   put a prop in stage n, the look a request would leave it in (an edit; 0 is its own sprite)
//   give <item> <n>      put items in the bag (an edit)
//   set <path> <value>   write a number into the World, such as `set time.minutes 1080` (an edit, not a key)
//   gold <n>             add gold (an edit)
//   order <upgrade>      order a tower upgrade at the smith's book; upgrade <id> has it built on the next step (an edit)
//   give <item> [n]      put items in the bag (an edit)
//   pass <minutes>       move the clock on that many game minutes (an edit: a brew finishes on the next step)
//   buy <item>, sell <item>     ask the store for one trade, as its screen does (only works at the stall)
//   repair [id]          ask for a tower repair, as the bench's screen does (only works at the bench; default `bench`)
//   brew <recipe>        ask the bench to start a brew; `collect` takes the finished potion
//   use <item>           eat or drink an item from the bag, as the bag screen does
//   name <text>          name the town, as the naming screen does (only works while the story asks for a name)
//   move <prop> <x> <y> [face]   stand a piece of the tower room's furniture at a spot in map pixels (brought onto the room's grid), without floating it there; `tidy` puts every piece back. The floating spell itself is the keys: interact or lock lifts, interact sets down, cast or lock turns, dodge sends it back
//   quick <n>            press quick-item key n (1 or 2); `quickset <n> <item>` puts an item in that slot
//   pickup               every piece lying in the mage's area goes into the bag at once, as if he had walked to each (an edit)
//
// Commands are separated by ; or new lines. 60 steps are one second.
import { MINE } from '../game/areas/mine';
import { enterFloor } from '../game/mine';
import { DIRS, vecOf, type Dir } from '../game/actors';
import { TILE } from '../game/area';
import { AREAS } from '../game/areas';
import { monsterRow } from '../game/data/monsters';
import { isShapeId, SHAPE_IDS, spellRow } from '../game/data/spells';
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

/** Turn script text into steps and edits. Throws on anything it does not understand. */
export function parseScript(text: string): Op[] {
  const ops: Op[] = [];
  const press = (intent: Partial<Intent>): void => { ops.push({ kind: 'steps', n: 1, intent: { ...IDLE, ...intent } }); };
  for (const line of text.split(/[;\n]/).map(s => s.trim()).filter(Boolean)) {
    const [cmd, a, b, c] = line.split(/\s+/);
    if (cmd === 'walk') {
      const v = vecOf(dir(a, line));
      ops.push({ kind: 'steps', n: num(b, line), intent: { ...IDLE, x: Math.sign(v.x), y: Math.sign(v.y) } });
    } else if (cmd === 'wait') ops.push({ kind: 'steps', n: num(a, line), intent: { ...IDLE } });
    else if (cmd === 'cast' && a !== undefined) { if (!isShapeId(a)) throw new Error(`"${line}": expected a shape (${SHAPE_IDS.join(', ')})`); press({ cast: true, shape: a }); }
    else if (cmd === 'cast') press({ cast: true });
    else if (cmd === 'dodge') press({ dodge: true });
    else if (cmd === 'lock') press({ lock: true });
    else if (cmd === 'rune') press({ rune: num(a, line) - 1 });
    else if (cmd === 'shape') { const id = a ?? ''; if (!isShapeId(id)) throw new Error(`"${line}": expected a shape (${SHAPE_IDS.join(', ')})`); press({ shape: id }); }
    else if (cmd === 'interact') press({ interact: true });
    else if (cmd === 'clear') press({ clear: true });
    else if (cmd === 'sleep') press({ sleep: true });
    else if (cmd === 'clock') {
      const [h, m] = (a ?? '').split(':').map(Number);
      if (h === undefined || !Number.isInteger(h) || !Number.isInteger(m ?? 0) || h < 0 || h > 23 || (m ?? 0) < 0 || (m ?? 0) > 59) throw new Error(`"${line}": expected a time like 23:30`);
      const minutes = h * 60 + (m ?? 0) + (h * 60 < DAY_START ? 24 * 60 : 0);
      if (minutes >= DAY_END) throw new Error(`"${line}": the day ends at 1:00`);
      ops.push({ kind: 'edit', run: w => { w.time.minutes = minutes; w.time.tick = 0; } });
    }
    else if (cmd === 'face') { const d = dir(a, line); ops.push({ kind: 'edit', run: w => { w.mage.dir = d; } }); }
    else if (cmd === 'tp') {
      const x = num(a, line) * TILE, y = num(b, line) * TILE;
      ops.push({ kind: 'edit', run: w => { w.mage.x = x; w.mage.y = y; } });
    } else if (cmd === 'set') {
      const keys = (a ?? '').split('.'), value = num(b, line);
      ops.push({ kind: 'edit', run: w => {
        // any object or list on the way: a list's items are read by their number, as a field
        const box = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
        let at: unknown = w;
        for (const k of keys.slice(0, -1)) at = box(at) ? at[k] : undefined;
        const last = keys[keys.length - 1] ?? '';
        if (!box(at) || typeof at[last] !== 'number') throw new Error(`"${line}": "${a}" is not a number in the World`);
        at[last] = value;
      } });
    } else if (cmd === 'area') {
      const area = AREAS[a ?? ''];
      if (!area) throw new Error(`"${line}": "${a}" is not an area (${Object.keys(AREAS).join(', ')})`);
      // the mine is a fresh floor each time: `area mine` goes down to its first floor, as the mouth does
      if (area.id === MINE) ops.push({ kind: 'edit', run: w => intoMine(w, 1) });
      else ops.push({ kind: 'edit', run: w => { w.mage.area = area.id; w.mage.x = area.start.x; w.mage.y = area.start.y; dropFlights(w); } });
    } else if (cmd === 'floor') {
      const n = Math.max(1, Math.round(num(a, line)));
      ops.push({ kind: 'edit', run: w => intoMine(w, n) });
    } else if (cmd === 'day') {
      const n = num(a, line);
      ops.push({ kind: 'edit', run: w => { w.time.day += n; } });
    } else if (cmd === 'monster') {
      const row = monsterRow(a ?? '').id, x = num(b, line) * TILE, y = num(line.split(/\s+/)[3], line) * TILE;
      ops.push({ kind: 'edit', run: w => {
        let n = 1;
        while (w.monsters.brains[`dev:${n}`]) n++;
        spawnMonster(w, w.mage.area, row, `dev:${n}`, x, y);
      } });
    } else if (cmd === 'calm') { const on = a !== 'off'; ops.push({ kind: 'edit', run: w => { w.monsters.calm = on; } }); }
    else if (cmd === 'mana') { const n = num(a, line); ops.push({ kind: 'edit', run: w => { w.mage.mana = Math.max(0, Math.min(w.mage.maxMana, n)); } }); }
    else if (cmd === 'pickup') ops.push({ kind: 'edit', run: pickUpAll });
    else if (cmd === 'xp') { const n = num(a, line); ops.push({ kind: 'edit', run: w => { w.progress.xp += n; } }); }
    else if (cmd === 'hint') { const id = a ?? ''; spellRow(id); ops.push({ kind: 'edit', run: w => { giveHint(w, [], id); } }); }
    else if (cmd === 'gold') { const n = num(a, line); ops.push({ kind: 'edit', run: w => { w.progress.gold = Math.max(0, w.progress.gold + n); } }); }
    else if (cmd === 'give') {
      const id = a ?? '', n = b === undefined ? 1 : num(b, line);
      if (!itemRow(id)) throw new Error(`"${line}": "${id}" is not an item`);
      ops.push({ kind: 'edit', run: w => { addItem(w.bag, id, n); } });
    } else if (cmd === 'pass') { const n = num(a, line); ops.push({ kind: 'edit', run: w => { w.time.minutes += n; } }); }
    else if (cmd === 'buy') press({ act: { kind: 'buy', item: a ?? '' } });
    else if (cmd === 'sell') press({ act: { kind: 'sell', item: a ?? '' } });
    else if (cmd === 'repair') press({ act: { kind: 'repair', repair: a ?? 'bench' } });
    else if (cmd === 'order') press({ act: { kind: 'order', upgrade: a ?? '' } });
    else if (cmd === 'learn') press({ act: { kind: 'learn', skill: a ?? '' } });
    else if (cmd === 'upgrade') { const id = a ?? ''; ops.push({ kind: 'edit', run: w => { w.tower.upgrades.order = { id, day: w.time.day - 1 }; } }); }
    else if (cmd === 'brew') press({ act: { kind: 'brew', recipe: a ?? '' } });
    else if (cmd === 'collect') press({ act: { kind: 'collect' } });
    else if (cmd === 'move') {
      const [, , , y, face] = line.split(/\s+/);
      press({ act: { kind: 'move', prop: a ?? '', x: Number(b), y: Number(y), ...(face ? { face } : {}) } });
    }
    else if (cmd === 'tidy') press({ act: { kind: 'tidy' } });
    else if (cmd === 'use') press({ act: { kind: 'use', item: a ?? '' } });
    else if (cmd === 'quick') press({ quick: num(a, line) - 1 });
    else if (cmd === 'quickset') press({ act: { kind: 'quick', slot: num(a, line) - 1, item: b ?? '' } });
    else if (cmd === 'hold') { if (/^\d+$/.test(a ?? '')) press({ hold: num(a, line) - 1 }); else ops.push({ kind: 'edit', run: w => { const i = w.bag.bar.indexOf(a ?? ''); if (i < 0) throw new Error(`"${line}": ${a} is not on the hotbar`); w.bag.held = i; } }); }
    else if (cmd === 'next') press({ cycle: 1 });
    else if (cmd === 'last') press({ cycle: -1 });
    else if (cmd === 'bar') press({ act: { kind: 'bar', item: a ?? '', ...(b !== undefined ? { slot: num(b, line) - 1 } : {}) } });
    else if (cmd === 'make') press({ act: { kind: 'make', ward: a ?? '' } });
    else if (cmd === 'place') press({ act: { kind: 'place', ward: a ?? '' } });
    else if (cmd === 'lift') press({ act: { kind: 'lift' } });
    else if (cmd === 'name') press({ act: { kind: 'name', name: line.slice(4).trim() } });
    else if (cmd === 'take') { const id = a ?? ''; if (!requestRow(id)) throw new Error(`"${line}": "${id}" is not a request`); press({ take: id }); }
    else if (cmd === 'track') { const id = a ?? ''; if (id && !requestRow(id)) throw new Error(`"${line}": "${id}" is not a request`); press({ track: id }); }
    else if (cmd === 'job') { const id = a ?? ''; if (!requestRow(id)) throw new Error(`"${line}": "${id}" is not a request`); ops.push({ kind: 'edit', run: w => { openRequest(w, [], id); } }); }
    else if (cmd === 'stage') { const area = a ?? '', prop = b ?? '', n = num(c, line); ops.push({ kind: 'edit', run: w => { setPropStage(w, area, prop, n); } }); }
    else if (cmd === 'deed') { const id = a ?? ''; ops.push({ kind: 'edit', run: w => { noteDeed(w, id); } }); }
    else throw new Error(`"${line}": unknown command (walk, wait, cast, dodge, lock, rune, interact, clear, sleep, clock, face, tp, monster, calm, area, day, mana, xp, hint, take, track, deed, set, gold, give, pass, hold, next, last, bar, make, place, lift, name, buy, sell, repair, order, upgrade, brew, collect, use, quick, quickset)`);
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

/** The `pickup` edit: every piece in the mage's area is his, without the walk (the rules' own pickup is stepDrops). */
/** Down into the mine at floor `n`, as the mouth or the lift take him: a fresh floor, at its ladder. */
function intoMine(w: World, n: number): void {
  w.mage.area = MINE;
  const at = enterFloor(w, n, []);
  w.mage.x = at.x; w.mage.y = at.y;
  dropFlights(w);
}

function pickUpAll(w: World): void {
  const here = dropsIn(w, w.mage.area);
  for (const d of here) {
    addItem(w.bag, d.item, d.count);
    if (w.mage.area !== HOME) w.bag.trip[d.item] = (w.bag.trip[d.item] ?? 0) + d.count;
  }
  w.drops.list = w.drops.list.filter(d => !here.includes(d));
}
