// The world as text, for looking at the game from a terminal or a test failure. Pure: runs in Node.
import { featureMarks } from '../features/tools';
import { alive } from '../game/actors';
import { exitAt, propAt, terrainAtPx, TILE, type Terrain } from '../game/area';
import { spellPressed } from '../game/runes';
import type { GameEvent } from '../game/events';
import { clockText } from '../game/calendar';
import { brewLeft } from '../game/alchemy';
import { areaOfPlaced } from '../game/defense';
import { ripe } from '../game/gather';
import { REQUESTS } from '../game/data/requests';
import { requestProgress } from '../game/requests';
import type { World } from '../game/world';
import { areaHere, stateHere } from '../game/here';

const GROUND: Record<Terrain, string> = { grass: '.', dirt: ':', cobble: '=', water: '~', forest: '%', planks: '_', sand: '-', stone: "'", rock: '^' };

/**
 * A map of the mage's area, one character per tile: @ the mage, v a villager, m a monster, o something a request put there, * a shot, # ground a
 * prop blocks, r a rock of the mine still standing, > an exit, g a gathering spot that can be picked and , one growing back, and . : = ~ % _ - for grass,
 * dirt, cobble, water, forest floor, floorboards and sand, ' for bare stone and ^ for the mine's solid rock.
 */
export function asciiMap(world: World): string {
  const area = areaHere(world);
  const rows: string[][] = [];
  for (let ty = 0; ty < area.rows; ty++) {
    const row: string[] = [];
    for (let tx = 0; tx < area.cols; tx++) {
      const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
      row.push(propAt(area, x, y) ? '#' : exitAt(area, x, y) ? '>' : GROUND[terrainAtPx(area, x, y)]);
    }
    rows.push(row);
  }
  const put = (x: number, y: number, ch: string): void => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (rows[ty]?.[tx] !== undefined) rows[ty][tx] = ch;
  };
  for (const p of area.props) if (p.plant) put(p.x, p.y - 1, ripe(world, area.id, p) ? 'g' : ',');
  for (const mark of featureMarks(world)) put(mark.x, mark.y, mark.ch);
  for (const p of world.defense.placed) if (areaOfPlaced(p) === area.id) put(p.x, p.y, p.ward === 'trap' ? 't' : p.ward === 'ward' ? 'w' : 'b');
  for (const s of world.spells.shots) put(s.x, s.y, '*');
  for (const a of stateHere(world).actors) if (alive(a)) put(a.x, a.y, a.kind === 'villager' ? 'v' : a.id === 'inn-door' ? 'D' : a.kind === 'obstacle' && a.team === 'town' ? 'B' : a.kind === 'obstacle' ? 'o' : 'm');
  put(world.mage.x, world.mage.y, '@');
  return rows.map(r => r.join('')).join('\n');
}

const n = (v: number): string => String(Math.round(v * 10) / 10);

/** One line saying where the game is. */
export function describe(world: World): string {
  const m = world.mage;
  const hurt = stateHere(world).actors.filter(a => a.hp < a.maxHp).map(a => `${a.id} ${a.hp}/${a.maxHp}`);
  const bag = Object.entries(world.bag.items).map(([item, count]) => `${item} ${count}`);
  return `step ${world.step} | day ${world.time.day} ${clockText(world.time.minutes)} | ${m.area} | mage at ${n(m.x)},${n(m.y)} (tile ${n(m.x / TILE)},${n(m.y / TILE)}) facing ${m.dir}, ${m.state}${m.lock ? ` locked on ${m.lock}` : ''}`
    + ` | hp ${m.hp}/${m.maxHp} mana ${m.mana}/${m.maxMana} | runes ${world.spells.combo.join('+') || '-'} (${spellPressed(world)?.id ?? 'no spell'}) | ${world.spells.shots.length} shots`
    + ` | ${stateHere(world).actors.length} actors${hurt.length ? ` (hurt: ${hurt.join(', ')})` : ''}${fight(world)} | gold ${world.progress.gold} xp ${world.progress.xp} | knows ${world.spells.known.length} spells`
    + ` | bag ${bag.length ? bag.join(', ') : 'empty'} | requests ${requests(world)}${tower(world)}${defense(world)}${world.story.guided ? ` | story ${world.story.beat || '-'} in ${world.story.town}` : ''}`;
}

/** Every request whose day has come: open ones with how far along they are (* once taken), ended ones with how they ended. */
function requests(world: World): string {
  const out = REQUESTS.flatMap(r => {
    const st = world.requests.byId[r.id];
    if (!st) return [];
    const p = requestProgress(world, r.id);
    return st.status === 'open' ? `${r.id}${st.taken ? '*' : ''} ${p.done}/${p.of}` : `${r.id} ${st.status}`;
  });
  return out.length ? out.join(', ') : 'none';
}

/** The bench and the quick slots, or '' while there is nothing to say about either. */
function tower(world: World): string {
  const b = world.tower.brew, q = world.tower.quick;
  const bench = b ? ` | brew ${b.recipe} ${b.ready ? 'ready' : `${brewLeft(world)} min left`}` : world.progress.unlocks.includes('brewing') ? ' | bench empty' : '';
  return bench + (q.some(Boolean) ? ` | quick ${q.map(i => i ?? '-').join(', ')}` : '');
}

/** The defenses standing and the defense night, or '' while there is neither. */
function defense(world: World): string {
  const d = world.defense, n = d.night;
  const placed = d.placed.length ? ` | defenses ${d.placed.map(p => `${p.ward}@${Math.round(p.x)},${Math.round(p.y)}${p.charges ? ` x${p.charges}` : ''}`).join(', ')}` : '';
  const night = n ? ` | night ${n.phase} wave ${n.wave} inn ${n.innHp} out ${n.out.length} queued ${n.queue.length} killed ${n.killed}` : d.sheltered.length ? ` | ${d.sheltered.length} in the inn` : '';
  return placed + night;
}

/** What the monsters near the mage are doing and whether a hit pause holds the world, or '' when all is quiet. */
function fight(world: World): string {
  const f = world.monsters.feel;
  const busy = stateHere(world).actors.filter(a => a.kind === 'monster' && a.state !== 'idle').map(a => `${a.id} ${a.state}`);
  const feel = [f.stop ? `pause ${f.stop}` : '', f.slow ? `slow ${f.slow}` : '', f.down ? `down ${f.down}` : ''].filter(Boolean);
  return (busy.length ? ` | ${busy.join(', ')}` : '') + (feel.length ? ` | ${feel.join(', ')}` : '');
}

/** One event on one line. */
export function formatEvent(e: GameEvent): string {
  const { type, ...rest } = e;
  const parts = Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'number' ? n(v) : typeof v === 'object' ? JSON.stringify(v) : v}`);
  return `${type} ${parts.join(' ')}`.trim();
}
