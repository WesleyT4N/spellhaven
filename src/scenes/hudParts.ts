// Which part of the HUD is being drawn: the drawing code names each part as it starts on it. Play does nothing with
// the names. The dev build's overlap check (src/dev/hudCheck.ts) listens to them, to tell a part's own pixels from
// the next one's and say which two are drawn over each other.
let listener: ((name: string) => void) | null = null;

/** What is drawn from here on belongs to this part of the HUD. A part's words are drawn later than its pictures, under the same name. */
export const hudPart = (name: string): void => listener?.(name);

/** Hear every name while `draw` runs. */
export function hearParts(hear: (name: string) => void, draw: () => void): void {
  listener = hear;
  try { draw(); } finally { listener = null; }
}
