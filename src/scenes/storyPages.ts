// The cutscenes the play scene opens by itself (overlays/cutscene.ts): the road into town that a new game starts on, a
// page of the story read in a room, the signs of a coming defense night, and the scenes a feature has ready. Each is
// made here whole, with its lines, its shots (shots.ts) and whoever stands there; the play scene says when, and puts it
// up. Looks only: nothing here changes the World.
import { newActor, type Actor } from '../game/actors';
import { TILE } from '../game/area';
import { nightNumber } from '../game/calendar';
import { CARDS, omenCard } from '../game/data/story';
import { bossOf, castOf, GATES } from '../game/data/waves';
import { areaHere } from '../game/here';
import { told } from '../game/story';
import type { World } from '../game/world';
import { must } from '../must';
import { CutsceneOverlay, MemoryOverlay, SpokenOverlay, type CutActor, type CutHost, type Film, type MemoryScene } from './overlays/cutscene';
import { fitShots } from './playCamera';
import { arrivalShots, duskShots, memoryShots, roomShots, scoutShots } from './shots';

/** What the opening shows of the town from above: its square. */
const TOWN_VIEW = { x: 24 * TILE, y: 11 * TILE };

/** The scene that puts a cutscene up: the slot it fills while it runs, and the World it is seen in. */
export interface StoryHost extends CutHost { readonly world: World }

/** A story card's lines, with the names filled in. None if there is no such card. */
const cardLines = (world: World, card: string): string[] => (CARDS[card] ?? []).map(l => told(world, l));

/** The road into town, the first thing a new game shows. */
export function openingPage(host: StoryHost): CutsceneOverlay | null {
  const { world } = host, lines = cardLines(world, 'opening');
  return lines.length ? new CutsceneOverlay(host, { lines, shots: fitShots(world, arrivalShots(lines.length, world.mage, TOWN_VIEW)), opens: 'dark', waits: true }) : null;
}

/**
 * A page of the story read in the room he stands in, the camera going from him to one of its things after another,
 * line by line (props by id; '' is the mage himself).
 */
export function roomPage(host: StoryHost, card: string, things: readonly string[]): CutsceneOverlay | null {
  const { world } = host, m = world.mage, props = areaHere(world).props, lines = cardLines(world, card);
  return lines.length ? new CutsceneOverlay(host, { lines, shots: fitShots(world, roomShots(lines.length, m, things.map(id => props.find(p => p.id === id) ?? m))), opens: 'here', waits: true }) : null;
}

/**
 * A sign of the coming night, by day or at dusk: a look at the east gate. By day it shows scouts, the first kinds of
 * monster that night's raid opens with, and at dusk one of every kind that is about to come in, its boss standing behind
 * them. (The morning's sign is a page read in his room: `roomPage`.)
 */
export function gatePage(host: StoryHost, omen: 'scout' | 'dusk', day: number): CutsceneOverlay | null {
  const { world } = host, lines = cardLines(world, omenCard(omen, day));
  if (!lines.length) return null;
  const gate = must(GATES.east, 'the east gate'), first = nightNumber(day) <= 1;
  const stand = (i: number, row: string, x: number, y: number): Actor =>
    newActor({ id: `cut:${i}`, kind: 'monster', team: 'wild', row, x: gate.x + x, y: gate.y + y, maxHp: 1 });
  const boss = bossOf(day), kinds = castOf(day).filter(row => row !== boss);
  const kind = (i: number): string => kinds[i % kinds.length] ?? 'bramble-imp';
  const cast: CutActor[] = omen === 'scout'
    ? (first ? [[-84, 2] as const] : [[-84, 2], [-52, -14], [-40, 16]] as const).map(([x, y], i) => ({ actor: stand(i, kind(first ? 0 : Math.min(i, 1)), x, y), flees: { x: 2.2, y: 0 } }))
    : [...([[-74, 6], [-44, -18], [-24, 16], ...(first ? [] : [[-104, 22], [-8, -12], [-132, -20]] as const)] as const).map(([x, y], i) => ({ actor: stand(i, kind(i), x, y) })),
      { actor: stand(9, boss, -168, 0) }];
  const n = lines.length, front = must(cast[0], 'a scout').actor;
  const shots = omen === 'scout' ? scoutShots(n, front) : duskShots(n, { x: gate.x - 40, y: gate.y }, { x: gate.x - 168, y: gate.y });
  return new CutsceneOverlay(host, { lines, shots: fitShots(world, shots), cast, opens: 'away' });
}

/** A scene with someone who is only a memory, talking to the mage. */
export const memoryPage = (host: StoryHost, memory: MemoryScene): MemoryOverlay =>
  new MemoryOverlay(host, memory, fitShots(host.world, memoryShots(memory.lines.length, memory, host.world.mage, memory.tall)));

/** A scene in which people talk. `ended` is called as it closes. */
export const filmPage = (host: StoryHost, film: Film, ended?: () => void): SpokenOverlay =>
  new SpokenOverlay(host, film.lines, { shots: fitShots(host.world, film.shots), opens: 'dark', darkens: true }, ended);
