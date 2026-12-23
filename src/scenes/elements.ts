// How each element looks wherever one is asked for, answered or shown: its rune's icon, its colour in a bar or a ring,
// and the light it gives. One table, so a lantern, a rune stone and a boss's shield mean the same thing by the same look.
// (The elements' particles are in particles.ts and spellBuilder.ts.)
export type Element = 'fire' | 'water' | 'earth' | 'wind';

/** Each element's rune, as a kit icon 20 pixels wide. */
export const ELEMENT_RUNE: Readonly<Record<Element, string>> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
/** Its flat colour on the screen. */
export const ELEMENT_COLOR: Readonly<Record<Element, string>> = { fire: '#f26b3a', water: '#5ab6e8', earth: '#6fc45a', wind: '#e4f4f6' };
/** Its light on the stage: red, green and blue, where 1 is a lamp at full. */
export const ELEMENT_GLOW: Readonly<Record<Element, readonly [number, number, number]>> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };
/** The effect that burns on a rune stone or in a lantern lit with it. */
export const ELEMENT_BURN = { fire: 'stone-burn-fire', water: 'stone-burn-water', earth: 'stone-burn-earth', wind: 'stone-burn-wind' } as const;
