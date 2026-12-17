// How hard the randomised tests try. CI sets TEST_DEPTH=quick on a pull request, where a lighter pass catches most
// slips sooner, and leaves it unset on main and on a run by hand, which play the full number. Not a test itself:
// tests/run.ts runs only the files directly in tests/.

/** True when TEST_DEPTH=quick: the randomised tests play a fifth as many games. */
export const QUICK = process.env.TEST_DEPTH === 'quick';

/** How many random games fast-check plays for each property. FC_RUNS sets it outright. */
export const RUNS = Number(process.env.FC_RUNS ?? (QUICK ? 30 : 150));

/** A hand-rolled random loop's length, `full` at the full depth and scaled down with RUNS. */
export const tries = (full: number): number => Math.max(1, Math.round(full * RUNS / 150));
