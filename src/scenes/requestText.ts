// Words for what a finished request paid, shared by the toast and the screens.
import { ITEMS } from '../game/data/items';
import { villagerRow } from '../game/data/villagers';
import type { Reward } from '../game/progress';

export const nameOfVillager = (id: string): string => villagerRow(id)?.name ?? id;

/** "+20 gold, +3 Turnip, +1 heart with Tobin." */
export function rewardLine(reward: Reward, hearts: number, villager: string): string {
  const parts = reward.gold ? [`+${reward.gold} gold`] : [];
  for (const i of reward.items ?? []) parts.push(`+${i.count} ${ITEMS.find(x => x.id === i.item)?.name ?? i.item}`);
  if (hearts) parts.push(`+${hearts} ${hearts === 1 ? 'heart' : 'hearts'} with ${nameOfVillager(villager)}`);
  return `${parts.join(', ')}.`;
}
