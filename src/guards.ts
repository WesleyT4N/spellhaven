// Type guards: checks that prove a value's type to the type checker, where the lint bans saying so with `as`.
// Each one looks at the value when the game runs, so what it promises is true. Plain and pure: any folder may import it.

/** A plain object: not null, not a list. */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A list of anything (Array.isArray alone would make its items `any`). */
export const isList = (v: unknown): v is unknown[] => Array.isArray(v);

/** A list of strings. */
export const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');

/** One of a fixed list of values, such as a union's members kept in a `const` list. */
export const oneOf = <T>(list: readonly T[], v: unknown): v is T => list.some(x => x === v);

/** An object's own keys, typed as its keys. */
export const keysOf = <T extends object>(o: T): Array<Extract<keyof T, string>> =>
  Object.keys(o).filter((k): k is Extract<keyof T, string> => k in o);

/** The page's element with this id, which must be of this kind (HTMLCanvasElement and so on). Throws if it is not. */
export function elementById<T extends Element>(id: string, kind: { new (): T }): T {
  const el = document.getElementById(id);
  if (!(el instanceof kind)) throw new Error(`the page has no ${kind.name} with the id "${id}"`);
  return el;
}
