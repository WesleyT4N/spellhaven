// How the queen's attack stands, for the game's tables and the scenes: plain readers that import no system, so the tables they
// are read by can load first.
import type { World } from '../../../game/world';

export interface SiegeState {
  /**
   * 'before': there is none (he has not gone down to her, or has come back up without beating her). 'on': he is in her hall and her
   * monsters are round the inn, until he leaves her hall with her gone. 'dawn': the morning after, everybody still in the inn
   * under the shield. 'opens': the shield is down and they are coming out. 'over': for good.
   */
  phase: 'before' | 'on' | 'dawn' | 'opens' | 'over';
  /** The scene of the monsters gathering has been shown. */
  shown: boolean;
  /** Steps until the next of them comes out of the inn. */
  wait: number;
}

export const newSiege = (): SiegeState => ({ phase: 'before', shown: false, wait: 0 });

/** Her monsters are at the shield over the inn. */
export const siegeOn = (world: World): boolean => world.siege.phase === 'on';
