// The tower's upgrades: what the mage saves gold for. Decided: they are a mix of a stronger mage and better tools
// at home, each costs gold and materials, is ordered from Isolde the smith and is built overnight, and each changes
// how the tower looks. Placeholders: which upgrades there are, every name, number and cost.

import { HOME_FLOOR } from '../areas/floors';
import { WORKSHOP } from '../areas/workshop';
import { TOWER_TOP } from '../areas/towerTop';

export interface UpgradeRow {
  id: string;
  name: string;
  /** 'mage' makes him stronger; 'tools' makes his work at home quicker or richer. */
  kind: 'mage' | 'tools';
  /** One line for the order screen: what it does. */
  about: string;
  gold: number;
  items: Array<{ item: string; count: number }>;
  /** An unlock flag that must be set before it can be ordered (the still is no use without the bench). */
  needs?: string;
  /** The floor of the tower it belongs to: it cannot be ordered until that stands (areas/floors.ts). */
  floor?: string;
}

/** What each upgrade changes. Read through the helpers in ../upgrades.ts. */
export const UPGRADE = {
  /** Mana crystal: this much more mana. */
  mana: 25,
  /** Stew pot: this much more health. */
  hp: 25,
  /** Rune door: mana comes back a point every this many steps (30 without it). */
  regenSteps: 22,
  /** Copper still: a brew takes this share of its time. */
  brew: 0.5,
  /** Drying rack: every gathering spot gives this many more. */
  gather: 1,
};

export const UPGRADES: UpgradeRow[] = [
  { id: 'pot', name: 'Stew pot', kind: 'mage', gold: 60, items: [{ item: 'firewood', count: 4 }], floor: HOME_FLOOR,
    about: `A pot of stew always on the fire. You have ${UPGRADE.hp} more health.` },
  { id: 'crystal', name: 'Mana crystal', kind: 'mage', gold: 80, items: [{ item: 'ore', count: 2 }], floor: HOME_FLOOR,
    about: `A glowing crystal for the tower. You have ${UPGRADE.mana} more mana.` },
  { id: 'rack', name: 'Drying rack', kind: 'tools', gold: 70, items: [{ item: 'firewood', count: 2 }, { item: 'thorn', count: 2 }], floor: HOME_FLOOR,
    about: 'Room to dry what you gather. Every gathering spot gives one more.' },
  { id: 'still', name: 'Copper still', kind: 'tools', gold: 90, items: [{ item: 'ore', count: 2 }, { item: 'shroom', count: 2 }], needs: 'brewing', floor: WORKSHOP,
    about: 'A still beside the bench. Potions brew in half the time.' },
  { id: 'door', name: 'Rune door', kind: 'mage', gold: 120, items: [{ item: 'ore', count: 3 }, { item: 'thorn', count: 2 }], floor: HOME_FLOOR,
    about: 'Runes carved round the tower door. Your mana comes back faster.' },
  { id: 'stormglass', name: 'Stormglass', kind: 'tools', gold: 400, items: [{ item: 'ore', count: 8 }, { item: 'crystal', count: 6 }], floor: TOWER_TOP,
    about: 'Stands on the top floor. Spells you cast into it make tomorrow\'s weather.' },
];

export const upgradeRow = (id: string): UpgradeRow | undefined => UPGRADES.find(u => u.id === id);
