// The monster table. Stream E owns it. The three monsters and their behaviors are decided; every number, and
// what each one drops, is a placeholder.
export interface MonsterRow {
  id: string;
  name: string;
  /** Path under assets/. */
  sprite: string;
  hp: number;
  /** Pixels per second. */
  speed: number;
  /** chaser: fast, runs at the mage. spitter: attacks from range. brute: slow, hits hard. */
  behavior: 'chaser' | 'spitter' | 'brute';
  /** HP one of its hits takes. */
  damage: number;
  /** Item ids from items.ts and the chance (0 to 1) each drops. */
  drops: Array<{ item: string; chance: number }>;
}

export const MONSTERS: MonsterRow[] = [
  { id: 'bramble-imp', name: 'Bramble Imp', sprite: 'monsters/bramble-imp.png', hp: 20, speed: 110, behavior: 'chaser', damage: 6, drops: [{ item: 'herb', chance: 0.5 }] },
  { id: 'capling', name: 'Capling', sprite: 'monsters/capling.png', hp: 20, speed: 60, behavior: 'spitter', damage: 8, drops: [{ item: 'shroom', chance: 0.5 }] },
  { id: 'lantern-shade', name: 'Lantern Shade', sprite: 'monsters/lantern-shade.png', hp: 40, speed: 40, behavior: 'brute', damage: 18, drops: [{ item: 'ore', chance: 0.5 }] },
];
