// Wood cutting's dev tools: a snapshot among the trees, and how the bot of the week gets its wood.
import { areaOf } from '../../game/areas';
import { countItem } from '../../game/bag';
import type { FeatureTools } from '../kinds';
import { felled } from './rules/timber';

const WIND = ['wind'], FOREST = 'forest';
/** A monster this near is fought before the next tree. */
const NEAR = 190;

export const timberTools: FeatureTools = {
  recipes: [{ id: 'wood', topic: 'forest', label: 'Fell trees with wind', from: 'day-3', script: 'area forest; teach; clock 9:00; tp 8 10; face n; mana 999; give potion-blue 6' }],
  fetch: {
    /** Cut trees by the forest path with the wind. Nothing happens before the wind rune wakes. */
    wood(bot, want, until, { fight, note }) {
      const w = bot.world, m = bot.mage, have = (): number => countItem(w.bag, 'wood'), away = (p: { x: number; y: number }): number => Math.hypot(m.x - p.x, m.y - p.y);
      if (have() >= want || !bot.canCast(WIND) || !bot.travel(FOREST)) return;
      const skip = new Set<string>(), down = (p: Parameters<typeof felled>[2]): boolean => felled(w, FOREST, p);
      for (let n = 0; n < 6 && have() < want && w.time.minutes < until; n++) {
        if (bot.foes().some(f => away(f) < NEAR)) { fight(); continue; }
        const tree = areaOf(FOREST).props.filter(p => p.tree && !skip.has(p.id) && !down(p) && p.x < 900).sort((a, b) => away(a) - away(b))[0];
        if (!tree) break;
        for (let cut = 0; cut < 4 && !down(tree); cut++) {
          bot.rest(12, 600);
          if (!bot.castAt(FOREST, tree, WIND, 30)) { skip.add(tree.id); break; }
        }
        if (down(tree)) { bot.note(`felled ${tree.id}`); bot.collect(); } else if (!skip.has(tree.id)) { note(`could not fell ${tree.id}`); skip.add(tree.id); }
      }
    },
  },
};
