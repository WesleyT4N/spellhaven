// What burns, smokes or drips on a prop, as toon particles held for as long as the prop shows (particleFx.ts): the fires
// in Maren's hearth, Isolde's forge, the tower room's fireplace and under the stew pot, sparks and smoke off the
// forge's and the tower's chimneys, drips off wet washing and smoke off burnt cabbages. Their sprites have none of
// it drawn in. Each spot is measured on its sprite (or its model) from the prop's base point, in map pixels: east,
// south and up. The spots are Claude's, read off the sprites.
import { FEATURE_PROPS } from '../features/looks';
import type { Prop } from '../game/area';
import type { ParticleFx } from './particleFx';
import type { SteadyName } from './worldRecipes';

/** Where on a prop an effect plays: east of its base point, south of it (toward the viewer), and up. */
type Spot = readonly [dx: number, dy: number, h: number];
/** A spot on an upright card, from the sprite pixel (sx, sy): just in front of the card, as high as the pixel is above its foot. */
const onCard = (p: Prop, sx: number, sy: number): Spot => [sx - p.foot.x, 1, p.foot.y - sy];

/** An effect that plays on a prop, and where. */
export interface PropEffect { name: SteadyName; at: (p: Prop) => Spot }
/** The effects of each sprite that has some, by the sprite's path. */
const BY_SPRITE: Readonly<Record<string, readonly PropEffect[]>> = {
  ...FEATURE_PROPS, // the features' own: the growing town's hot pool
  // the fire stands on the coals in the middle of the ring of stones: above the model's top (5 up), and far enough in
  // front of its upright fire card (14 behind its foot) that no tongue of it starts behind the card
  'props/hearth.png': [{ name: 'campfire', at: () => [0, -9, 7] }],
  // on the logs in the firebox, far enough in front of the model's front that none of it starts inside; and off the chimney's top
  'props/forge-hot.png': [{ name: 'forge-fire', at: () => [1, 3, 19] }, { name: 'chimney-sparks', at: () => [0, -4, 64] }],
  'props/forge.png': [{ name: 'forge-embers', at: () => [1, 3, 15] }],
  'props/upgrade-pot.png': [{ name: 'pot-fire', at: p => onCard(p, 11.5, 37) }],
  'props/upgrade-chimney.png': [{ name: 'chimney-smoke', at: p => onCard(p, 12.5, 19) }],
  // behind the bars of its little door
  'props/stove.png': [{ name: 'stove-fire', at: p => onCard(p, 19, 47) }],
  'props/washing-wet.png': [{ name: 'drips', at: p => onCard(p, 32, 28) }],
  'props/cabbages-burnt.png': [{ name: 'smoulder', at: () => [-2, -12, 4] }],
};
/** The tower room's fireplace: the fire on its logs, behind the grate, in front of the box it is drawn on. */
const FIREPLACE: Spot = [-1, 1, 13];

/** Hold the effects of one prop, drawn as `sprite` (its sprite for the state it is in), for another step. */
export function propFx(parts: ParticleFx, p: Prop, sprite: string): void {
  if (p.id === 'fireplace') parts.hold(`prop:${p.id}`, 'hearth-fire', p.x + FIREPLACE[0], p.y + FIREPLACE[1], FIREPLACE[2]);
  const list = BY_SPRITE[sprite];
  if (!list) return;
  for (const { name, at } of list) {
    const [dx, dy, h] = at(p);
    parts.hold(`prop:${p.id}:${name}`, name, p.x + dx, p.y + dy, h);
  }
}
