// How the alchemy bench looks: broken until it is mended, then bubbling while a brew is on and glinting once the
// potion is ready. Stream H owns this file. It reads the World and holds no state; the two looping effect sheets
// keep time by the World's step count, so they are not in the play scene's list of effects.
import type { Ctx } from '../engine/gfx';
import { BENCH_USE, canBrew } from '../game/alchemy';
import { areaOf } from '../game/areas';
import { fxFrame } from '../game/fx';
import type { World } from '../game/world';
import { drawFrame } from './worldFx';

/** The bench's sprite for the state it is in. */
export const benchSprite = (world: World): string => canBrew(world) ? 'props/bench.png' : 'props/bench-broken.png';

/** Where the cauldron sits on the bench sprite, measured from the bench's base point. */
export const CAULDRON = { x: -14, y: -42 };

/** Over the bench, in map pixels: steam and bubbles while it brews, a sparkle when the potion is ready. */
export function drawBench(c: Ctx, world: World): void {
  const brew = world.tower.brew;
  if (!brew) return;
  const bench = areaOf(world.mage.area).props.find(p => p.use === BENCH_USE);
  if (!bench) return;
  const name = brew.ready ? 'brew-ready' : 'brew-bubbles';
  drawFrame(c, name, fxFrame({ name, t: world.step }), bench.x + CAULDRON.x, bench.y + CAULDRON.y);
}
