// What the last mage's trail adds to the maps: her old spells, standing on areas that are not its own.
import type { FeatureContent } from '../kinds';
import { echoArea } from './rules/echoes';

export const trailContent: FeatureContent = { stands: echoArea };
