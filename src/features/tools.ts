// The dev tools every feature brings (see kinds.ts), for src/dev/: script commands, preview snapshots, marks on the
// text map, entries of the script and the bot's errands. Only the dev tools import this, so none of it is in the player's build. A new feature adds itself to TOOLS.
import type { Bot } from '../dev/bot';
import type { Command } from '../dev/commands';
import type { Recipe } from '../dev/snapshots';
import type { ScriptEntry } from '../dev/scriptEntry';
import type { World } from '../game/world';
import type { FeaturePreview, FeatureTools, Outing } from './kinds';
import { descentTools } from './descent/dev/tools';
import { growingTools } from './growing/dev/tools';
import { mineTools } from './mine/dev';
import { primerTools } from './primer/dev/tools';
import { queenTools } from './queen/dev/tools';
import { raisingTools } from './raising/dev/tools';
import { siegeTools } from './siege/dev/tools';
import { supperTools } from './supper/dev/tools';
import { timberTools } from './timber/dev';
import { trailTools } from './trail/dev';

const TOOLS: readonly FeatureTools[] = [timberTools, mineTools, trailTools, growingTools, raisingTools, queenTools, descentTools, siegeTools, supperTools, primerTools];

export const FEATURE_COMMANDS: Readonly<Record<string, Command>> = Object.fromEntries(TOOLS.flatMap(t => Object.entries(t.commands ?? {})));
export const FEATURE_RECIPES: readonly Recipe[] = TOOLS.flatMap(t => [...t.recipes]);
/** How `area <id>` puts the mage into a feature's area that needs more than standing him at its start. */
export const FEATURE_ENTER: Readonly<Record<string, ((world: World) => void) | undefined>> = Object.fromEntries(TOOLS.flatMap(t => Object.entries(t.enter ?? {})));
export const featureMarks = (world: World): Array<{ x: number; y: number; ch: string }> => TOOLS.flatMap(t => [...(t.marks?.(world) ?? [])]);
export const featureScript = (): ScriptEntry[] => TOOLS.flatMap(t => t.script?.() ?? []);
/** How the script editor shows a feature's entry, or null for one that is none's. */
export function featurePreview(id: string): FeaturePreview | null {
  for (const t of TOOLS) { const p = t.preview?.(id); if (p) return p; }
  return null;
}
/** What the bot does about the features each morning of its week. */
export function runErrands(bot: Bot, attempt: (what: string, run: () => boolean) => boolean): void {
  for (const t of TOOLS) t.errands?.(bot, attempt);
}

const FETCH: Readonly<Record<string, NonNullable<FeatureTools['fetch']>[string] | undefined>> = Object.fromEntries(TOOLS.flatMap(t => Object.entries(t.fetch ?? {})));
/** Send the bot out for an item a feature gives, until he carries `want` of it or the clock says `until`. */
export const fetchItem = (item: string, bot: Bot, want: number, until: number, out: Outing): void => FETCH[item]?.(bot, want, until, out);
