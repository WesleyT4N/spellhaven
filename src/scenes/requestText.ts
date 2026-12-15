// Words for what a finished request paid, shared by the toast and the screens.
import { ITEMS } from '../game/data/items';
import { villagerRow } from '../game/data/villagers';
import type { Reward } from '../game/progress';

export const nameOfVillager = (id: string): string => villagerRow(id)?.name ?? id;

/** "+20 gold, +3 Turnip, +1 heart with Tobin." */
export function rewardLine(reward: Reward, hearts: number, villager: string): string {
  const parts = reward.gold ? [`+${reward.gold} gold`] : [];
  for (const i of reward.items ?? []) parts.push(`+${i.count} ${ITEMS.find(x => x.id === i.item)?.name ?? i.item}`);
  if (hearts >= 1) parts.push(`+${hearts} ${hearts === 1 ? 'heart' : 'hearts'} with ${nameOfVillager(villager)}`);
  else if (hearts > 0) parts.push(`${nameOfVillager(villager)} likes you a little more`);
  return `${parts.join(', ')}.`;
}

/** The words before a request's title in the talk box, by what the villager is saying about it. */
const TALK_TAG = { ask: 'New request', remind: 'Request', thanks: 'Request done', sorry: 'Request spoiled' } as const;
/** The line in the talk box's top right corner while a villager talks about a request. */
export const talkTag = (about: keyof typeof TALK_TAG, title: string): string => `${TALK_TAG[about]}: ${title}`;
