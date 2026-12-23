// What supper in the square changes about the game's areas and its people: the table and the four lanterns stand on the square,
// and whoever is at the table is there and not on their own way home.
import type { FeatureContent } from '../kinds';
import { atTable } from './rules/reading';
import { supperStands } from './rules/stands';

export const supperContent: FeatureContent = { stands: supperStands, keeps: atTable };
