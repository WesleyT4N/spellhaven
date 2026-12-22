// The dev tools every feature brings (see kinds.ts), for src/dev/: script commands, preview snapshots and marks on the
// text map. Only the dev tools import this, so none of it is in the player's build. A new feature adds itself to TOOLS.
import type { Command } from '../dev/commands';
import type { Recipe } from '../dev/snapshots';
import type { World } from '../game/world';
import type { FeatureTools } from './kinds';
import { mineTools } from './mine/dev';
import { trailTools } from './trail/dev';

const TOOLS: readonly FeatureTools[] = [mineTools, trailTools];

export const FEATURE_COMMANDS: Readonly<Record<string, Command>> = Object.fromEntries(TOOLS.flatMap(t => Object.entries(t.commands ?? {})));
export const FEATURE_RECIPES: readonly Recipe[] = TOOLS.flatMap(t => t.recipes ?? []);
/** How `area <id>` puts the mage into a feature's area that needs more than standing him at its start. */
export const FEATURE_ENTER: Readonly<Record<string, ((world: World) => void) | undefined>> = Object.fromEntries(TOOLS.flatMap(t => Object.entries(t.enter ?? {})));
export const featureMarks = (world: World): Array<{ x: number; y: number; ch: string }> => TOOLS.flatMap(t => [...(t.marks?.(world) ?? [])]);
