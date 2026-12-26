// What a feature hands to the game. A feature is a part of the game in a folder of its own (src/features/mine/): its
// rules, its tables, how it looks and sounds, and its dev tools. The shared files of the game do not name it. They
// read the lists beside this file, where a feature adds one line for each kind of thing it brings:
//
//   content.ts   its monsters, items and areas, its people's
//                names, what it does to the mage's numbers        read by the game's tables and systems
//   rules.ts     its slot in the World, its steps, its arrivals   read by world.ts
//   events.ts    what its step reports, what he may ask of it     read by events.ts, intent.ts and the scenes
//   looks.ts     its effects, sounds, music, blows and toasts     read by the scenes
//   views.ts     what it shows from frame to frame                read by worldLooks.ts
//   tools.ts     its dev commands, snapshots, map marks, script   read by the dev tools
//
// They are six lists and not one because the game's tables are read by the very modules a feature's rules are built
// on, and the sounds and effects by the very modules a feature's view is: one list would close an import loop. This
// file is types only.
import type { Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import type { Exit, Area, Prop } from '../game/area';
import type { ItemRow } from '../game/data/items';
import type { MonsterRow } from '../game/data/monsters';
import type { GameEvent } from '../game/events';
import type { Tag } from '../game/effects';
import type { Tier } from '../game/hitFeel';
import type { Act, Intent } from '../game/intent';
import type { World } from '../game/world';
import type { Bot } from '../dev/bot';
import type { Command } from '../dev/commands';
import type { ScriptEntry } from '../dev/scriptEntry';
import type { Recipe } from '../dev/snapshots';
import type { HdView } from '../scenes/hdView';
import type { Emitter } from '../scenes/particles';
import type { Film, MemoryScene } from '../scenes/overlays/cutscene';
import type { Overlay } from '../scenes/overlays/overlay';
import type { Vision } from '../scenes/overlays/vision';
import type { ParticleFx } from '../scenes/particleFx';
import type { PropEffect } from '../scenes/propFx';
import type { Mark } from '../scenes/requestView';
import type { AmbienceName, MusicName, SoundName } from '../scenes/sound';
import type { Rect } from '../scenes/ui';
import type { FeatureEvent } from './events';

/** Something a feature puts in the store: an item, its price, and the level it waits for if it is not for sale yet, with the icon that says a level of what. */
export interface ShelfRow { item: string; price: number; from?: { icon: string; level: number } }

export interface FeatureContent {
  /** Rows of the monster table and the item table, in the order the bag and the lab show them. */
  monsters?: readonly MonsterRow[];
  items?: readonly ItemRow[];
  /** What the store sells because of it, now or soon, beside the items with a price of their own (`buy`). */
  shelf?(world: World): readonly ShelfRow[];
  /** Its areas by id. Each has a slot in every World. */
  areas?: Readonly<Record<string, Area>>;
  /** Which of its areas lie under a roof or a mountain: no weather comes into them. */
  under?: readonly string[];
  /** Areas that stand differently from one World to another, by id: the area as it is in this World. Its own, or one of the game's (one feature at most changes each). The same state gives the same Area. */
  areaIn?: Readonly<Record<string, (world: World) => Area>>;
  /** What it stands on areas that are not its own: any area as it is in this World, given back with that on it, or as it came. The same things on the same area give the same Area. */
  stands?(world: World, area: Area): Area;
  /** The names of people it brings who are not villagers, by id. */
  names?: Readonly<Record<string, string>>;
  /** How many times its damage a spell of the mage's does now, by its element. */
  dealt?(world: World, tag: Tag): number;
  /** The share of a blow the mage takes now. */
  taken?(world: World): number;
  /** The share of a hit an actor of its own takes now, whatever the element: 1 for all of it. */
  takes?(world: World, a: Actor): number;
  /** Has it taken this villager over for now, so that their own day and their gossip leave them alone? */
  keeps?(world: World, villager: string): boolean;
  /** The clock stands still now: nobody passes out in the middle of its fight. */
  holdsClock?(world: World): boolean;
  /** Steps between points of the mage's mana coming back, from what they would be. */
  manaSteps?(world: World, steps: number): number;
}

export interface FeatureRules {
  /** One step of the foes it steps itself (`MonsterRow.own`), after the mage and his spells and right before the other monsters, so what they do to him is read this step. */
  foes?(world: World, events: GameEvent[]): void;
  /** One step of its own, once the day, the mage, his spells and the monsters have had theirs and before drops fall. It reads what the step has reported so far. */
  step?(world: World, events: GameEvent[]): void;
  /** Another, right after the requests have had theirs: for a feature that reads which were finished, or what a menu asked for (`intent.act`). */
  after?(world: World, intent: Intent, events: GameEvent[]): void;
  /** A new game starts (`newGame`; a bare World stays as its slot was made). */
  begin?(world: World): void;
  /** The mage came through `exit` into one of its areas: where he comes out, or null for the exit's own spot. */
  arrive?(world: World, exit: Exit, events: GameEvent[]): { x: number; y: number } | null;
}

/** Something struck in the world that is not a hit on an actor: how hard it lands, whether it kicks the screen, and what pops up over it. */
export interface Blow { tier: Tier; kicks: boolean; dx: number; dy: number; x: number; y: number; pop?: string }

/** What grew over a day, for the page after it: its icon, its level, how far it is to the next (0 to 1), and what the day added. */
export interface DayGrowth { icon: string; level: number; amount: number; gained: number }

export interface FeatureLook<E extends FeatureEvent> {
  /** Which events are this feature's. */
  owns(e: GameEvent): e is E;
  /** What an event sounds like. */
  sounds(e: E): readonly SoundName[];
  /** The effects an event plays. */
  effects(e: E, parts: Pick<ParticleFx, 'burst'>): void;
  /** An event that lands like a blow (hitFeelView.ts), or null. */
  blow(e: E): Blow | null;
  /** The line an event puts at the top of the screen, if any. */
  toast?(e: E): string | null;
  /** What burns, steams or drips on its props, by sprite path (scenes/propFx.ts). */
  props?: Readonly<Record<string, readonly PropEffect[]>>;
  /** What each of its monsters' attacks sounds like, by row. */
  strikes?: Readonly<Record<string, SoundName>>;
  /** The track of each of its areas that has one. */
  music?: Readonly<Record<string, MusicName>>;
  /** The steady noise of each of its areas that has one, whatever the weather. */
  ambience?: Readonly<Record<string, AmbienceName>>;
  /** What plays now, where that changes with what is going on: a track, or 'quiet' for no music at all. Null when it has nothing to say. */
  track?(world: World): MusicName | 'quiet' | null;
  /** What the page between two days says of what is coming (daySummary.ts), once no attack on the town is. */
  morning?(world: World): string | null;
  /** Something that grows from day to day, which that page shows as a bar with what the day added; null for nothing. */
  grew?(world: World): DayGrowth | null;
  /** Areas lit as the dead of night whatever the hour, by the glow of the mage's staff. */
  dark?: readonly string[];
}

/** Something heavy coming down: how hard it kicks the screen, and its sound. It kicks straight down, or to the `side` it fell to (1 east, -1 west). */
export interface Thud { tier: Tier; sound: SoundName; side?: 1 | -1 }

/** Effects by name, for the burst table (worldRecipes.ts). */
export type Bursts = Readonly<Record<string, readonly Emitter[]>>;

/** What a view may do when the mage uses one of its props. */
export interface Hands {
  open(o: Overlay): void;
  /** Ask the rules for something at the next step. */
  ask(a: Act): void;
  /** Somebody says a line over their head. */
  say(who: string, line: string): void;
}

/** What a feature shows that lasts longer than an event: each game makes one (scenes/worldLooks.ts) and asks it every frame. Looks only; nothing here changes the World. */
export interface FeatureView {
  onEvents(events: readonly GameEvent[], parts: ParticleFx, world: World): void;
  /** One step of the scene: hold what stands in the mage's area, and age what is showing. */
  step(world: World, parts: ParticleFx): void;
  /** Marks over heads. */
  marks(world: World): readonly Mark[];
  /** A scene with someone who is only a memory, ready to open. Handed over once. */
  takeMemory(): MemoryScene | null;
  /** A look in on somewhere else, ready to open. Handed over once. */
  takeVision?(): Vision | null;
  /** A scene in which people talk among themselves, ready to open. Handed over once. */
  takeFilm?(): Film | null;
  /** The mage is in a new area: nothing that was showing follows him. */
  clear(): void;
  /** The mage used a prop (`use` is its `Prop.use`). It answers for its own. */
  used?(world: World, use: string, prop: string, hands: Hands): void;
  /** Something heavy that came down since this was last asked. Asked until it has no more. */
  takeThud?(): Thud | null;
  /** Is this prop changing now, so that `draw` draws it in place of the scene? */
  busy?(p: Prop, world: World): boolean;
  /** Draw a busy prop on the stage. False if it cannot, and the scene draws it as it stands. */
  draw?(v: HdView, p: Prop, sprite: string, world: World): boolean;
  /** The light its things give. */
  lights?(v: HdView, world: World): void;
  /** Whatever else it stands on the stage that is neither a prop nor an actor. */
  stage?(v: HdView, world: World): void;
  /** Its own part of the HUD (named with `hudPart`): the room it takes now, its pictures, and its words, which are drawn after everybody's pictures. */
  hudRoom?(world: World): Rect | null;
  hud?(c: Ctx, world: World): void;
  hudText?(c: Ctx, world: World): void;
  /** Something worth looking up at: the camera goes toward this point (map pixels) by `k`, 0 (it stays on the mage) to 1. */
  gaze?(): { x: number; y: number; k: number; past?: number } | null;
  /** People of its own in the mage's area who can say a line over their heads and are not actors. */
  speakers?(world: World): ReadonlyArray<Pick<Actor, 'id' | 'x' | 'y'>>;
}

/** What the week's bot does while it is out for something: how it fights what comes near, and where it writes down what it could not do. */
export interface Outing { fight(): void; note(text: string): void }

export type FeaturePreview = (() => Overlay) | 'toast' | 'page' | { by(line: number): string | null };
export interface FeatureTools {
  /** Commands of the dev script (dev/script.ts), by name. */
  commands?: Readonly<Record<string, Command>>;
  /** Areas that `area <id>` cannot simply stand the mage in: put him there. */
  enter?: Readonly<Record<string, (world: World) => void>>;
  /** Moments to try it from at once, in the Jump to menu and by link (dev/snapshots.ts). Never empty: a feature comes with a quick way to play it. */
  recipes: readonly [Recipe, ...Recipe[]];
  /** Letters it adds to the text map of the mage's area (dev/ascii.ts), at map pixels. */
  marks?(world: World): ReadonlyArray<{ x: number; y: number; ch: string }>;
  /** Its entries of the script (script/script.json), for the script editor and the checks. */
  script?(): ScriptEntry[];
  /** How the script editor shows one of its entries: on a screen of its own, as a line at the top of the picture, or line by line in a cutscene's frame, or in the talk box of whoever says each line (`by`, null for the story's own). Null for an entry that is not its. */
  preview?(id: string): FeaturePreview | null;
  /** What the bot does about it each morning of its week (dev/week.ts). `attempt` runs a job and notes it if it fails. */
  errands?(bot: Bot, attempt: (what: string, run: () => boolean) => boolean): void;
  /** How the bot gets an item only this feature gives, by the item's id: go and get it until he carries `want` of it, or the clock says `until`. */
  fetch?: Readonly<Record<string, (bot: Bot, want: number, until: number, out: Outing) => void>>;
}
