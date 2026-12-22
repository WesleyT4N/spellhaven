// What a feature hands to the game. A feature is a part of the game in a folder of its own (src/features/mine/): its
// rules, its tables, how it looks and sounds, and its dev tools. The shared files of the game do not name it. They
// read the lists beside this file, where a feature adds one line for each kind of thing it brings:
//
//   content.ts   its monsters, items and areas                    read by the game's tables
//   rules.ts     its slot in the World, its step, its arrivals    read by world.ts
//   events.ts    what its step reports                            read by events.ts and the scenes
//   looks.ts     its effects, sounds, music and blows             read by the scenes
//   views.ts     what it shows from frame to frame             read by the play scene
//   tools.ts     its dev commands, snapshots and map marks        read by the dev tools
//
// They are six lists and not one because the game's tables are read by the very modules a feature's rules are built
// on, and the sounds and effects by the very modules a feature's view is: one list would close an import loop. This
// file is types only.
import type { Exit, Area } from '../game/area';
import type { ItemRow } from '../game/data/items';
import type { MonsterRow } from '../game/data/monsters';
import type { GameEvent } from '../game/events';
import type { Tier } from '../game/hitFeel';
import type { World } from '../game/world';
import type { Command } from '../dev/commands';
import type { Recipe } from '../dev/snapshots';
import type { Emitter } from '../scenes/particles';
import type { MemoryScene } from '../scenes/overlays/cutscene';
import type { ParticleFx } from '../scenes/particleFx';
import type { Mark } from '../scenes/requestView';
import type { MusicName, SoundName } from '../scenes/sound';
import type { FeatureEvent } from './events';

export interface FeatureContent {
  /** Rows of the monster table and the item table, in the order the bag and the lab show them. */
  monsters?: readonly MonsterRow[];
  items?: readonly ItemRow[];
  /** Its areas by id. Each has a slot in every World. */
  areas?: Readonly<Record<string, Area>>;
  /** Areas that stand differently from one World to another, by id: the area as it is in this World. */
  areaIn?: Readonly<Record<string, (world: World) => Area>>;
  /** What it stands on areas that are not its own: any area as it is in this World, given back with that on it, or as it came. The same things on the same area give the same Area. */
  stands?(world: World, area: Area): Area;
}

export interface FeatureRules {
  /** One step of its own, once the day, the mage, his spells and the monsters have had theirs and before drops fall. It reads what the step has reported so far. */
  step(world: World, events: GameEvent[]): void;
  /** The mage came through `exit` into one of its areas: where he comes out, or null for the exit's own spot. */
  arrive?(world: World, exit: Exit, events: GameEvent[]): { x: number; y: number } | null;
}

/** Something struck in the world that is not a hit on an actor: how hard it lands, whether it kicks the screen, and what pops up over it. */
export interface Blow { tier: Tier; kicks: boolean; dx: number; dy: number; x: number; y: number; pop?: string }

export interface FeatureLook<E extends FeatureEvent> {
  /** Which events are this feature's. */
  owns(e: GameEvent): e is E;
  /** What an event sounds like. */
  sounds(e: E): readonly SoundName[];
  /** The effects an event plays. */
  effects(e: E, parts: Pick<ParticleFx, 'burst'>): void;
  /** An event that lands like a blow (hitFeelView.ts), or null. */
  blow(e: E): Blow | null;
  /** What each of its monsters' attacks sounds like, by row. */
  strikes?: Readonly<Record<string, SoundName>>;
  /** The track of each of its areas that has one. */
  music?: Readonly<Record<string, MusicName>>;
  /** Areas lit as the dead of night whatever the hour, by the glow of the mage's staff. */
  dark?: readonly string[];
}

/** Effects by name, for the burst table (worldRecipes.ts). */
export type Bursts = Readonly<Record<string, readonly Emitter[]>>;

/** What a feature shows that lasts longer than an event: the play scene makes one with each game and asks it every frame. Looks only; nothing here changes the World. */
export interface FeatureView {
  onEvents(events: readonly GameEvent[], parts: ParticleFx): void;
  /** One step of the scene: hold what stands in the mage's area, and age what is showing. */
  step(world: World, parts: ParticleFx): void;
  /** Marks over heads. */
  marks(world: World): readonly Mark[];
  /** A scene with someone who is only a memory, ready to open. Handed over once. */
  takeMemory(): MemoryScene | null;
  /** The mage is in a new area: nothing that was showing follows him. */
  clear(): void;
}

export interface FeatureTools {
  /** Commands of the dev script (dev/script.ts), by name. */
  commands?: Readonly<Record<string, Command>>;
  /** Areas that `area <id>` cannot simply stand the mage in: put him there. */
  enter?: Readonly<Record<string, (world: World) => void>>;
  /** Recipes a preview page can open in (dev/snapshots.ts). */
  recipes?: readonly Recipe[];
  /** Letters it adds to the text map of the mage's area (dev/ascii.ts), at map pixels. */
  marks?(world: World): ReadonlyArray<{ x: number; y: number; ch: string }>;
}
