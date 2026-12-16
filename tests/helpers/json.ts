// Reading and editing loose JSON in the tests (asset files, and old saves edited by hand) without `any`: each
// reader checks the value at a path is the kind asked for, and throws naming the path if it is not. A path is
// dotted keys ('world.areas.town'); a list's items are read by their number ('rows.0'). Not a test itself:
// tests/run.ts runs only the files directly in tests/.
import assert from 'node:assert/strict';
import { isJson, isList, isRecord, type JsonValue } from '../../src/guards';

export type Obj = Record<string, unknown>;

/** Whatever is at `path` under `root` ('' is `root` itself), or undefined if the path runs out. */
export function at(root: unknown, path: string): unknown {
  let v = root;
  for (const k of path ? path.split('.') : []) v = isRecord(v) ? v[k] : isList(v) ? v[Number(k)] : undefined;
  return v;
}

/** JSON text that holds an object. */
export function parseObj(text: string): Obj {
  const v: unknown = JSON.parse(text);
  if (!isRecord(v)) throw new Error('the JSON text is not an object');
  return v;
}

/** The object at `path`. */
export function obj(root: unknown, path = ''): Obj {
  const v = at(root, path);
  if (!isRecord(v)) throw new Error(`no object at "${path}"`);
  return v;
}

/** The list at `path`. */
export function list(root: unknown, path: string): unknown[] {
  const v = at(root, path);
  if (!isList(v)) throw new Error(`no list at "${path}"`);
  return v;
}

/** The number at `path`. */
export function num(root: unknown, path: string): number {
  const v = at(root, path);
  if (typeof v !== 'number') throw new Error(`no number at "${path}"`);
  return v;
}

/** The string at `path`. */
export function str(root: unknown, path: string): string {
  const v = at(root, path);
  if (typeof v !== 'string') throw new Error(`no string at "${path}"`);
  return v;
}

/** `v` sent through JSON text and back, checked to come back equal: it was plain data that a save can hold. */
export function jsonCopy<T>(v: T): T {
  const copy: unknown = JSON.parse(JSON.stringify(v));
  assert.deepStrictEqual(copy, v);
  return copy;
}

/** JSON text as JSON data. */
export function parseJson(text: string): JsonValue {
  const v: unknown = JSON.parse(text);
  if (!isJson(v)) throw new Error('not JSON data');
  return v;
}

/** A value that must be a JSON object (an asset file, a game table seen as data). */
export function jsonObject(v: unknown): { [k: string]: JsonValue } {
  if (!isRecord(v) || !isJson(v)) throw new Error('not a JSON object');
  return v;
}
