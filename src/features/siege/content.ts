// What the queen's attack changes about the game's numbers: the day's clock stands still while he is in her hall, so he can
// take as long as he likes.
import type { FeatureContent } from '../kinds';
import { siegeOn } from './rules/reading';

export const siegeContent: FeatureContent = { holdsClock: siegeOn };
