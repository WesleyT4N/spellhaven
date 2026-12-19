// Every area in the game, by id. A stream that adds an area adds one line here.
import type { Area } from '../area';
import { beach } from './beach';
import { forest } from './forest';
import { hill } from './hill';
import { MINE, mineFloor } from './mine';
import { mountain } from './mountain';
import { tower } from './tower';
import { town } from './town';

export const AREAS: Record<string, Area> = {
  town,
  forest,
  hill,
  tower,
  beach,
  mountain,
  // the mine's floors are made from a seed as the mage goes down (areas/mine.ts, here.ts): this is its first floor as
  // the seed 1 lays it out, for anything that reads the mine without a World
  [MINE]: mineFloor(1, 1).area,
};

export function areaOf(id: string): Area {
  const a = AREAS[id];
  if (!a) throw new Error(`no area "${id}"`);
  return a;
}
