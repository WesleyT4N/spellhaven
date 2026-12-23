// The way down to the mage queen as tables: where the last mage's seal lies, and what opening it takes. Every number here is a
// placeholder of Claude's.

/** The last mage's seal in the mine, as the story's list of things done has it (features/trail/). */
export const SEAL_MENDED = 'echo:old-seal';
/** Where her seal lies: the floor of the mine, and how far from where the mage comes in (tiles), as the trail has it. */
export const SEAL = { floor: 5, tx: 2, ty: -2 } as const;
/** Steps from the seal's opening until the dust has settled and the stair can be taken: a little longer than the last mage waits before she appears beside it. */
export const SETTLES = 84;

/** What the interact key does at the seal once the light reaches it, and the word for it on the touch screen's button. */
export const SEAL_USE = 'open-way';
export const DESCENT_USES = { [SEAL_USE]: 'Open' } as const;
