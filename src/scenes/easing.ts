// The curves that what moves on the screen by steps goes by: how far through it is, and how far along that puts it, both
// from 0 to 1. Looks only.

/** How far `t` steps are through `of` of them: 0 at the start and before it, 1 at the end and after it. */
export const share = (t: number, of: number): number => Math.max(0, Math.min(1, t / of));
/** Slow off, quick through the middle, slow to stop. */
export const ease = (k: number): number => k * k * (3 - 2 * k);
/** Quick off, then slower and slower to a stop. */
export const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);
