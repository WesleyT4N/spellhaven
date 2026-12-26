// Claims the type checker cannot see. The lint bans TypeScript's `!` and `as` (eslint.config.js), so where the code
// knows something is there, it says so with `must`: the same claim, but checked when the game runs. A broken claim
// throws at once, naming what was missing, instead of carrying undefined on into the rules or the drawing.
//
// Plain and pure: src/game/, src/engine/ and src/scenes/ may all import it.

/** A value the code knows is there. Throws, naming `what`, if it is undefined or null. */
export function must<T>(value: T | null | undefined, what: string): T {
  return value ?? missing(what);
}

/** Throws, naming what is not there: `value ?? missing(...)` is `must` for code that runs many times a step and names it with a template, which is then only put together when it is needed. */
export function missing(what: string): never { throw new Error(`missing ${what}`); }
