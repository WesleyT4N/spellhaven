// The play scene: the area the mage is in, drawn with a camera that follows him, under the HUD and any open
// overlays. It owns the World and is the only thing that steps it. Each step it reads the controls, steps the
// World (unless an overlay is open), and turns the events that come back into effects and sounds.
import { sprite, view, H, type Ctx } from '../engine/gfx';
import { DEV_TOOLS } from '../flags';
import { isPillar, newActor, vecOf, type Actor } from '../game/actors';
import { areaH, areaW, TILE, type Area, type Prop } from '../game/area';
import { ripe } from '../game/gather';
import { IDLE, type Act, type Intent } from '../game/intent';
import { storeOpen } from '../game/store';
import { plantRow } from '../game/data/plants';
import { dousable } from '../game/data/monsters';
import { stateOf } from '../game/states';
import { eventsOf, type GameEvent } from '../game/events';
import { stepFx, type Fx } from '../game/fx';
import { DEFENSES_UNLOCK, isDefenseActor, nightAhead, type Placed } from '../game/defense';
import { onStairs } from '../game/crossing';
import { liveSteps } from '../game/hitFeel';
import { skillPoints, unlocked } from '../game/progress';
import { CARDS, omenCard } from '../game/data/story';
import { line } from '../game/script';
import { told } from '../game/story';
import { closesWeek, weekOf } from '../game/calendar';
import { BED_USE, canRest } from '../game/time';
import { bossOf, castOf, GATES } from '../game/data/waves';
import { nightNumber } from '../game/calendar';
import { CutsceneOverlay, MemoryOverlay, SpokenOverlay, type Cut, type CutActor, type Film } from './overlays/cutscene';
import { newGame, stepWorld, type World } from '../game/world';
import { areaHere, stateHere } from '../game/here';
import { heightAt } from '../game/height';
import { touchActive } from '../engine/input';
import { drawBody, drawMage, drawStandee, staffTip } from './characterView';
import { readControls, type Controls } from './controls';
import { clearShown, fanShown, mainButtonUse } from './touch';
import { clockBottom, drawClock, drawClockText, skyColour } from './day';
import { leftBottom, rowShapes } from './layout';
import { drawRaidWays } from './raidWaysView';
import { nightPanels, defenseFx, BarrierView, drawPlaceGhost, drawDefensesGround, drawNightHud, drawNightText, slowedFx, moatFx, wardHd, wardsStanding } from './defenseView';
import { cropProps, drawPlots } from './gardenView';
import { GroundCache } from './groundView';
import { LandGround, LandView } from './landView';
import { HitFeelView } from './hitFeelView';
import { floating } from '../game/furniture';
import { drawHud, drawHudText } from './hud';
import type { Shape } from '../game/data/spells';
import { drawDevBoxes, drawSpellArea } from './devBoxes';
import { drawLock, drawMonster, drawMonsterBody, drawRemains, drawWarnings, remainsFromEvents, spitFx, stepRemains, type Remains } from './monsterView';
import { drawNotesText, notesFromEvents, stepNotes, type Note } from './notes';
import { drawRemarks, overHead, remarksFromEvents, say, stepRemarks, type Remark } from './remarks';
import { drawDropsHd } from './dropView';
import { drawFloatFloor, drawFloatHints, floatLift, ROOM_PROP } from './furnitureView';
import { BagOverlay } from './overlays/bag';
import { BenchOverlay } from './overlays/bench';
import { StoreOverlay } from './overlays/store';
import { OrdersOverlay } from './overlays/orders';
import { hasUpgrade, ORDERS_USE, ordersOpen, smithGone } from '../game/upgrades';
import { benchSprite, brewFx, daylight, drawOnProp } from './towerView';
import { GrimoireOverlay } from './overlays/grimoire';
import { drawToasts, stepToasts, toastsFromEvents, type Toast } from './toasts';
import { Menus } from './menus';
import { OverlayStack } from './overlays/overlay';
import { DaySummaryOverlay } from './overlays/daySummary';
import { OptionsOverlay } from './overlays/options';
import { PauseOverlay } from './overlays/pause';
import { SleepOverlay } from './overlays/sleep';
import { NameOverlay } from './overlays/naming';
import { WeekSummaryOverlay } from './overlays/weekSummary';
import { HudNews } from './hudNews';
import { hudCovers } from './hudRoom';
import { drawStoryEdge, storyMarks } from './storyView';
import { drawQuest, drawQuestText, questBox, QuestTracker } from './questView';
import { devSeam } from './devSeam';
import { must } from '../must';
import { saveGame } from './saving';
import { toTitle, type Scene } from './scene';
import { BoardOverlay } from './overlays/board';
import { QuestLogOverlay } from './overlays/requests';
import { talkBox, TalkOverlay } from './overlays/talk';
import { drawObstacle, drawObstacleBody, MARK_FRONT, MARK_HALF, requestMarks, requestTitle, stagedSprite } from './requestView';
import { talkTag } from './requestText';
import { isIndoors } from './shadows';
import { SoundDirector } from './sound';
import { TimberView } from './timberView';
import { WeatherView } from './weatherFx';
import { drawFx, fxFromEvents, statesFx } from './worldFx';
import { ParticleFx } from './particleFx';
import { propFx } from './propFx';
import { hdFor, HdView, nightOf } from './hdView';
import { arrivalShots, duskShots, memoryShots, roomShots, scoutShots, type Shot } from './shots';
import { PITCH } from '../engine/diorama';
import { drawIris, irisFull, irisRadius, IRIS_OPEN_STEPS } from './iris';
import { hingeOf, modelFor, modelOf, type V } from './hdModels';
import { inGround, shapeOf } from './shapes';
import { isDark } from '../features/looks';
import type { Hands } from '../features/kinds';
import { VisionOverlay, type Vision } from './overlays/vision';
import { newViews } from '../features/views';
import { ShieldView } from './shieldView';

/** How many steps the screen takes to come up from black after a rest. */
const FADE_STEPS = 24;

/** How far above his feet the middle of the transition's circle is: about the middle of his body. */
const IRIS_UP = 15;
/** The lowest that middle goes, from the floor: gone down a stairwell, only his hat is left to close on. */
const IRIS_LOW = 2;

/** How much of the screen's height the rune row and the hotbar take at the bottom. */
const BOTTOM_BARS = 80;

/** What the opening shows of the town from above: its square. How far past an area's edge a cutscene's shot may look, in map pixels. */
const TOWN_VIEW = { x: 24 * TILE, y: 11 * TILE }, PAST_EDGE = 70;

/** How much closer the HD stage's camera comes inside a room, at most: less on a narrow screen, so the walls stay in view. */
const ROOM_ZOOM = 1.5;
/** How far the camera rises with him as he climbs a room's stairs, as a share of how high he is. */
const CLIMB_CAM = 0.7;
/**
 * How far it has risen, as a share of that, by how much of the way up he has behind him: evenly but for a gentle start
 * and stop, so it never outruns him, which would look like him slipping back.
 */
const climbed = (way: number): number => {
  const soft = 0.15, ends = (w: number): number => w * w / (2 * soft * (1 - soft));
  return way < soft ? ends(way) : way > 1 - soft ? 1 - ends(1 - way) : (way - soft / 2) / (1 - soft);
};
/** The hour the mine is lit as (past midnight: the dark of night), and how high above his feet the staff's glow hangs there. */
const CAVE_CLOCK = 1440 + 90, STAFF_GLOW_H = 30;

export class PlayScene implements Scene {
  world: World;
  /** Effects playing in the world. Looks only: not part of the World and not saved. */
  fx: Fx[] = [];
  /** The effects drawn as toon particles on the stage (particleFx.ts): the spells', and nearly every other. Looks only, like fx. */
  readonly particles = new ParticleFx();
  /** Pickup notes floating over the world. Looks only, like fx. */
  notes: Note[] = [];
  /** What villagers are saying over their heads (remarks.ts). */
  remarks: Remark[] = [];
  /** Steps left of the fade up from black after a rest. */
  fade = 0;
  /** Steps left of the circle opening on him after he arrives in another area (iris.ts). */
  iris = 0;
  /** Lines of text shown at the top of the screen for a moment (a fizzle, a new spell). Not saved either. */
  toasts: Toast[] = [];
  overlays = new OverlayStack();
  /** The menus the player opens: how each is built. Which key opens and shuts which is in menus.ts. */
  private menus = new Menus(this.overlays, {
    pause: () => new PauseOverlay(() => this.quit(), () => this.overlays.push(new OptionsOverlay()), devSeam.pause?.(this)),
    bag: () => new BagOverlay(this.world, this.ask),
    craft: () => new BagOverlay(this.world, this.ask, 'craft'),
    // with skill points to spend it opens on the skill tree
    grimoire: () => new GrimoireOverlay(this.world, this.ask, skillPoints(this.world.progress) > 0 ? 'skills' : 'spells'),
    requests: () => new QuestLogOverlay(this.world, id => this.tracks.push(id)),
    board: () => new BoardOverlay(this.world, id => this.takes.push(id)),
    store: () => new StoreOverlay(this.world, this.ask),
    bench: () => new BenchOverlay(this.world, this.ask),
    orders: () => new OrdersOverlay(this.world, this.ask),
  }, () => this.sound.menuOpened(this.world));
  /** The screen kick, flashes, recoil and damage numbers (looks only). */
  feel = new HitFeelView();
  /** Trees being cut: which are shaking or falling (looks only). */
  timber = new TimberView();
  /** The barriers' domes: asleep, raised and going out. */
  barriers = new BarrierView();
  /** The dome over the inn on a night with a shield. */
  shield = new ShieldView();
  /** What the features show from frame to frame (src/features/): the last mage's old spells and her scenes (looks only). */
  views = newViews();
  /** Monsters that have died, playing their death where they fell (looks only). */
  remains: Remains[] = [];
  /** Plays the sounds and music for what happens. Not part of the World. */
  sound = new SoundDirector();
  /** The last few events, newest last, for the dev overlay and the dev hook. */
  recent: Array<{ step: number; event: GameEvent }> = [];
  /** The ground of the area he is in, drawn once and kept (looks only). */
  private ground = new GroundCache();
  /** The tall grass and the fires in it (looks only). */
  private land = new LandView();
  /** What has been burned, dug and watered of that ground, drawn over it (looks only). */
  private landGround = new LandGround();
  private weather = new WeatherView();
  /** The area whose sprites have all been put on the HD stage's atlas (looks only). */
  private warmFor: Area | null = null;
  /** This frame's props that stand still, and the ink id each one's model got when the still scenery was recorded (in the same order). */
  private stills: Prop[] = []; private stillIds: number[] = [];
  /** The HD stage's sheets and atlases for this scene's world (hdView.ts). The dev hook asks it where things are on the screen. */
  readonly hdView = new HdView();
  /** This frame's world went onto the HD stage, not onto the flat layer. */
  private onStage = false;
  private showDebug = false;
  /** Draw the dev boxes (devBoxes.ts) without the dev overlay's text: the asset lab's test ground sets it. */
  showBoxes = false;
  /** Draw where a spell of this shape would land now, for the lab's test ground. */
  showArea: Shape | null = null;
  /** The player said yes at the bed: the next step's intent asks to sleep. */
  private wantSleep = false;
  /** The same on a defense day, when the bed only offers a rest until dusk. */
  private wantRest = false;
  /** A cutscene's view and the stand-ins it shows, while one runs (overlays/cutscene.ts). Looks only. */
  cut: Cut | null = null;
  /** Steps spent in cutscenes so far: the World stands still in one, but the wind and the water go on, and never jump back. */
  private cutSteps = 0;
  /** Requests chosen on the board, waiting to be pressed: one goes into each step's intent (looks to the rules like a key). */
  private takes: string[] = [];
  /** The same for a quest chosen in the quest log to follow ('' is the story's goal). */
  private tracks: string[] = [];
  /** The quest tracker's memory of the quest just done (questView.ts). Looks only. */
  private quests = new QuestTracker();
  /** What on the HUD has just changed, and so shows for a moment. Looks only. */
  private news = new HudNews();
  /** How the mage moved during this step of a cast: the way he faces (cast-walk clip), any other way (the sidestep clip) or not at all. */
  shuffling: 'forward' | 'strafe' | null = null;
  /** He moved this step while locked onto a foe, and not toward it: the guard-step clip plays in place of the walk. */
  guarding = false;
  /** Something a menu asked the rules for (a trade, a brew, eating): it goes on the next step's intent. */
  private pendingAct: Act | null = null;
  /** How the defense night went, kept from its last moment for the morning's summary. */
  private lastNight: Extract<GameEvent, { type: 'night-ended' }> | null = null;
  /** Menus call this to ask the rules for something. */
  readonly ask = (act: Act): void => { this.pendingAct = act; };
  /** What a feature's view may do when the mage uses one of its props. */
  private readonly hands: Hands = { open: o => this.overlays.push(o), ask: this.ask, say: (who, text) => say(this.remarks, who, text) };

  /** The opening card has been shown (it is shown once, before the first step of a new game). */
  private opened = false;

  /**
   * With no World given this is a new game: the story's first morning (newGame). `keep: false` is for a scene that
   * is not the player's game (the asset lab's test ground): it never saves.
   */
  constructor(world: World = newGame((Date.now() & 0x7fffffff) || 1), private opts: { keep?: boolean } = {}) { this.world = world; }
  /** This is the player's own game: it saves as it goes. */
  get keeps(): boolean { return this.opts.keep !== false; }
  private save(): void { if (this.keeps) saveGame(this.world); }

  /** Show another World in place of this one, with nothing playing in it yet (the dev build's replays go back and forth with it). */
  show(world: World): void {
    this.world = world;
    this.overlays.clear();
    this.cut = null; this.pendingAct = null; this.lastNight = null; this.warmFor = null;
    this.fx.length = 0; this.notes.length = 0; this.remarks.length = 0; this.remains.length = 0; this.toasts.length = 0; this.recent.length = 0;
    this.fade = 0; this.iris = 0; this.cutSteps = 0;
    this.particles.clear(); this.feel.clear(); this.timber.clear();
    this.barriers = new BarrierView(); this.shield = new ShieldView(); this.quests = new QuestTracker(); this.news = new HudNews();
  }

  update(): void {
    const w = this.world, touch = touchActive();
    this.step(readControls({ use: touch && mainButtonUse(w) !== null, clear: clearShown(w), fan: touch && fanShown(w) ? w.spells.shapes : null, row: rowShapes(w) }));
  }

  /** One step with the given controls. Returns the World's events (none while an overlay is open). */
  step(controls: Controls): GameEvent[] {
    if (DEV_TOOLS && controls.debug) this.showDebug = !this.showDebug;
    if (controls.mute && !this.overlays.top?.capturing?.()) this.sound.toggleMute();
    const canDefend = unlocked(this.world, DEFENSES_UNLOCK);
    this.storyPages();
    if (this.iris > 0) this.iris--; // the circle goes on opening under a menu or a line of talk
    if (this.overlays.top?.covers) {
      // a look in on somewhere else: the real World comes up out of the dark after it
      this.overlays.update(controls.ui);
      this.fade = FADE_STEPS;
      return [];
    }
    if (this.overlays.open) {
      const before = this.overlays.count;
      // a menu's own key shuts it, and the requests key opens the log over the board (menus.ts); the rest is the menu's
      if (!this.menus.keys(controls, canDefend)) this.overlays.update(controls.ui);
      this.sound.inMenu(this.world, controls.ui, this.overlays.count < before, this.overlays.count > before);
      // in a cutscene the World stands still, but what burns and smokes and the wind do not
      if (this.cut) { this.cutSteps++; this.holdSteady(); this.particles.step(this.world, staffTip(this.world, this)); }
      // a menu that stays open and asked for something (a trade at the store, a brew): the World takes one step
      // to carry it out, and the menu hears what came of it
      if (this.pendingAct && this.overlays.open) {
        const top = this.overlays.top, events = this.stepRules(this.takeAct({ ...IDLE }));
        this.onEvents(events);
        top?.onEvents?.(events);
        return events;
      }
      return [];
    }
    // a menu key opens its menu (menus.ts); the craft key only once there is something to make
    // (not on his way through an exit: the world would drop what the menu asked for)
    if (this.world.crossing <= 0 && this.menus.keys(controls, canDefend)) return [];
    const take = this.takes.shift(), track = this.tracks.shift();
    const intent = this.takeAct({ ...controls.intent, ...(take ? { take } : {}), ...(track !== undefined ? { track } : {}), ...(this.wantSleep ? { sleep: true } : {}), ...(this.wantRest ? { rest: true } : {}) });
    this.wantSleep = this.wantRest = false;
    return this.advance(intent);
  }

  /** The World takes one step. Every step of it goes through here. */
  private stepRules(intent: Intent): GameEvent[] {
    devSeam.beforeStep?.(this, intent);
    return stepWorld(this.world, intent);
  }

  /** One step of the World with this intent, whatever menus are open, and everything that is seen and heard of it. */
  advance(intent: Intent): GameEvent[] {
    const mx = this.world.mage.x, my = this.world.mage.y;
    const live = liveSteps(this.world), crossing = this.world.crossing > 0;
    const events = this.stepRules(intent);
    // a hit pause holds how he moves and the effects too, so an impact's first frame stays up for as long as the world stands still
    const frozen = liveSteps(this.world) === live;
    if (!frozen) {
      this.shuffling = this.castMove(this.world.mage.x - mx, this.world.mage.y - my);
      this.guarding = this.guardMove(this.world.mage.x - mx, this.world.mage.y - my);
    }
    this.onEvents(events);
    this.news.step(events);
    if (!frozen) { stepFx(this.fx); stepNotes(this.notes); stepRemarks(this.remarks, who => this.inView(who)); this.holdSteady(); this.particles.step(this.world, staffTip(this.world, this)); }
    else if (onStairs(this.world)) { this.holdSteady(); this.particles.step(this.world, staffTip(this.world, this)); } // the fire burns on while he walks the stairs
    this.feel.step(frozen && !crossing); // on his way through an exit the world stands still too, but nobody was struck: the picture must not shudder
    if (!frozen) stepRemains(this.remains, this.particles);
    if (!frozen) {
      // a tree coming down: its crown lands with a thud that kicks the screen
      this.timber.step(this.world, this.particles);
      this.barriers.step(this.world, this.particles);
      this.shield.step(this.world, this.particles);
      for (const crash of this.timber.takeCrashes()) { this.feel.thud(crash.side, 0, 2); this.sound.play('tree-crash'); }
      for (const v of this.views) { const thud = v.takeThud?.(); if (thud) { this.feel.thud(0, 1, thud.tier); this.sound.play(thud.sound); } }
    }
    for (const v of this.views) {
      const memory = this.overlays.open ? null : v.takeMemory();
      if (memory) this.overlays.push(new MemoryOverlay(this, memory, this.inside(memoryShots(memory.lines.length, memory, this.world.mage, memory.tall))));
    }
    for (const v of this.views) {
      const film = this.overlays.open ? null : v.takeFilm?.();
      if (film) this.film(film);
    }
    for (const v of this.views) {
      const vision = v.takeVision?.();
      if (vision) this.overlays.push(this.lookIn(vision));
    }
    if (this.fade > 0) this.fade--;
    stepToasts(this.toasts);
    return events;
  }

  /**
   * Stream K: the pages the story puts up by itself. A new game opens on the road into town, and while the story
   * waits for the town's name (the 'name' beat, also after loading a save made just then) the naming screen is up.
   */
  private storyPages(): void {
    const s = this.world.story;
    if (!s.guided || this.overlays.open) return;
    const opening = CARDS.opening?.map(l => told(this.world, l));
    if (opening && !this.opened && s.beat === 'arrive' && this.world.step === 0) this.overlays.push(new CutsceneOverlay(this, { lines: opening, shots: this.inside(arrivalShots(opening.length, this.world.mage, TOWN_VIEW)), opens: 'dark', waits: true }));
    else if (s.beat === 'name' && this.pendingAct?.kind !== 'name') this.overlays.push(new NameOverlay('town', name => this.ask({ kind: 'name', name })));
    this.opened = true;
  }

  /** This step's intent, with whatever a menu asked for added to it. */
  private takeAct(intent: Intent): Intent {
    if (!this.pendingAct) return intent;
    const act = this.pendingAct;
    this.pendingAct = null;
    return { ...intent, act };
  }

  /** Locked onto a foe and walking any way but toward it: he sidesteps or backs off still facing it (the guard-step clip). */
  private guardMove(dx: number, dy: number): boolean {
    const m = this.world.mage;
    if (m.state !== 'walk' || m.lock === null || (!dx && !dy)) return false;
    const v = vecOf(m.dir);
    return (dx * v.x + dy * v.y) / (Math.hypot(dx, dy) * Math.hypot(v.x, v.y)) <= 0.64;
  }

  /** Which way a move of (dx, dy) during a cast goes, against the way he faces (his facing is locked while he casts). */
  private castMove(dx: number, dy: number): 'forward' | 'strafe' | null {
    const m = this.world.mage;
    if (m.state !== 'cast' || (!dx && !dy)) return null;
    const v = vecOf(m.dir);
    // within about 50 degrees of his facing is walking forward; sideways and backwards are the sidestep
    return (dx * v.x + dy * v.y) / (Math.hypot(dx, dy) * Math.hypot(v.x, v.y)) > 0.64 ? 'forward' : 'strafe';
  }

  /** React to what the rules reported. Each stream adds its own line (notes, opening an overlay). */
  private onEvents(events: GameEvent[]): void {
    fxFromEvents(this.particles, events);
    this.particles.onEvents(events, this.world);
    this.weather.onEvents(events);
    defenseFx(this.particles, events); // I
    this.barriers.onEvents(events);
    this.shield.onEvents(events, this.particles);
    for (const v of this.views) v.onEvents(events, this.particles, this.world);
    this.feel.onEvents(events, this.fx, this.particles, this.world.mage.id);
    this.timber.onEvents(events, this.particles); // wood cutting: a tree shakes at a cut, and falls
    remainsFromEvents(this.remains, events);
    this.sound.afterStep(this.world, events);
    notesFromEvents(this.notes, events);
    remarksFromEvents(this.remarks, events);
    if (events.some(e => e.type === 'mage-woke')) { this.fx.length = 0; this.particles.clear(); }
    toastsFromEvents(this.toasts, events);
    // the quest tracker's seal on a story goal just done rings like a request done (a request's own event already does)
    if (this.quests.update(this.world, events) === 'story') this.sound.play('request-done');
    // a new area: nothing playing follows him there, and the circle that closed on him opens again
    if (events.some(e => e.type === 'area-changed')) { this.fx.length = 0; this.particles.clear(); this.notes.length = 0; this.remarks.length = 0; for (const v of this.views) v.clear(); this.iris = IRIS_OPEN_STEPS; }
    for (const e of eventsOf(events, 'talk')) this.overlays.push(new TalkOverlay(this.world, e.villager, e.line, e.request && e.about ? talkTag(e.about, requestTitle(e.request)) : undefined, e.more ? [...e.more] : [])); // C
    for (const e of eventsOf(events, 'story-card')) { const card = CARDS[e.card]; if (card) this.overlays.push(this.roomPage(card.map(l => told(this.world, l)), ['bench', 'bed'])); } // K
    // G: using the board opens it, and whatever a request clears off the map goes in a puff of dust
    if (events.some(e => e.type === 'interact' && e.use === 'board')) this.menus.open('board');
    for (const e of eventsOf(events, 'request-cleared')) this.particles.burst('death-puff', e.x, e.y);
    this.onTowerEvents(events); // H
    for (const event of events) this.recent.push({ step: this.world.step, event });
    if (this.recent.length > 8) this.recent.splice(0, this.recent.length - 8);
    this.onDayEvents(events);
  }

  /** Day loop (stream B): the bed asks before the mage sleeps, and each new morning is saved and summed up. */
  private onDayEvents(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'interact' && e.use === BED_USE) {
        // I: no sleeping through the defense night
        if (canRest(this.world)) this.overlays.push(new SleepOverlay(() => { this.wantRest = true; }, true));
        else if (nightAhead(this.world)) this.toasts.push({ text: 'No sleeping tonight: the monsters come at dusk.', t: 0 });
        else this.overlays.push(new SleepOverlay(() => this.sleepSoon()));
      }
      if (e.type === 'night-ended') this.lastNight = e;
      if (e.type === 'day-ended') {
        this.fx.length = 0; this.particles.clear(); this.notes.length = 0; this.remains.length = 0; this.fade = 0; this.iris = 0;
        // K: the defense night closes a week: the week's page lies under the night's, so it is read after it
        const week = closesWeek(e.day) && (e.reason === 'defended' || e.reason === 'overrun' || e.reason === 'dawn');
        if (week) this.overlays.push(new WeekSummaryOverlay(this.world, weekOf(e.day), e.reason !== 'overrun'));
        this.overlays.push(new DaySummaryOverlay(e, this.world, this.lastNight?.day === e.day ? this.lastNight : null, week ? line('screen.week.open') : undefined));
        this.lastNight = null;
      }
      if (e.type === 'day-started') this.save();
      if (e.type === 'rested') { this.fade = FADE_STEPS; this.fx.length = 0; this.particles.clear(); this.notes.length = 0; }
      if (e.type === 'night-omen') this.omen(e.omen, e.day);
    }
  }

  /**
   * A page of the story read in the room he stands in, the camera going from him to one of its things after another,
   * line by line (props by id; '' is the mage himself).
   */
  private roomPage(lines: readonly string[], things: readonly string[]): CutsceneOverlay {
    const m = this.world.mage, props = areaHere(this.world).props;
    return new CutsceneOverlay(this, { lines, shots: this.inside(roomShots(lines.length, m, things.map(id => props.find(p => p.id === id) ?? m))), opens: 'here', waits: true });
  }

  /** A scene in which people talk (cutscene.ts), and the page after it. The World comes up out of the dark once all of it is over. */
  private film(film: Film): void {
    const over = (): void => { this.fade = FADE_STEPS; };
    this.overlays.push(new SpokenOverlay(this, film.lines, { shots: this.inside(film.shots), opens: 'dark', darkens: true }, film.after ? undefined : over));
    if (film.after) this.overlays.pushUnder(film.after(this, over));
  }

  /** A look in on a stand-in World, shown by a scene of its own (overlays/vision.ts). */
  private lookIn(vision: Vision): VisionOverlay {
    const there = new PlayScene(vision.world, { keep: false });
    return new VisionOverlay(there, { ...vision, shots: there.inside(vision.shots) });
  }

  /** The shots of a cutscene, moved so that none looks far past the edge of the area. */
  private inside(shots: readonly Shot[]): Shot[] {
    const area = areaHere(this.world), rest = this.roomZoom();
    const fit = (v: number, size: number, seen: number, past: number): number => (seen - past * 2 >= size ? size / 2 : Math.max(seen / 2 - past, Math.min(size - seen / 2 + past, v)));
    return shots.map(s => ({ ...s, x: fit(s.x, areaW(area), view.w / rest / s.zoom, PAST_EDGE), y: fit(s.y, areaH(area), H / rest / s.zoom, PAST_EDGE) }));
  }

  /**
   * A sign of the coming night. The morning's is a page of lines, read after the day's summary. The other two are
   * looks at the east gate: scouts by day, the first kinds of monster that night's raid opens with, and at dusk
   * one of every kind that is about to come in, its boss standing behind them.
   */
  private omen(omen: 'morning' | 'scout' | 'dusk', day: number): void {
    const lines = (CARDS[omenCard(omen, day)] ?? []).map(l => told(this.world, l));
    if (!lines.length) return;
    if (omen === 'morning') { this.overlays.pushUnder(this.roomPage(lines, ['mat', ''])); return; }
    const gate = must(GATES.east, 'the east gate'), first = nightNumber(day) <= 1;
    const stand = (i: number, row: string, x: number, y: number): Actor =>
      newActor({ id: `cut:${i}`, kind: 'monster', team: 'wild', row, x: gate.x + x, y: gate.y + y, maxHp: 1 });
    const boss = bossOf(day), kinds = castOf(day).filter(row => row !== boss);
    const kind = (i: number): string => kinds[i % kinds.length] ?? 'bramble-imp';
    const cast: CutActor[] = omen === 'scout'
      ? (first ? [[-84, 2] as const] : [[-84, 2], [-52, -14], [-40, 16]] as const).map(([x, y], i) => ({ actor: stand(i, kind(first ? 0 : Math.min(i, 1)), x, y), flees: { x: 2.2, y: 0 } }))
      : [...([[-74, 6], [-44, -18], [-24, 16], ...(first ? [] : [[-104, 22], [-8, -12], [-132, -20]] as const)] as const).map(([x, y], i) => ({ actor: stand(i, kind(i), x, y) })),
        { actor: stand(9, boss, -168, 0) }];
    const n = lines.length, front = must(cast[0], 'a scout').actor;
    const shots = omen === 'scout' ? scoutShots(n, front) : duskShots(n, { x: gate.x - 40, y: gate.y }, { x: gate.x - 168, y: gate.y });
    this.overlays.push(new CutsceneOverlay(this, { lines, shots: this.inside(shots), cast, opens: 'away' }));
  }

  /** The page is being hidden or closed: save, so the day can be picked up where it was left. */
  leave(): void { this.save(); }

  /** The next step's intent asks to sleep: the bed's question was answered yes (or the dev build's cheat chose it). */
  sleepSoon(): void { this.wantSleep = true; }

  /** Save and go back to the title screen (the pause menu's button). */
  private quit(): void {
    this.save();
    toTitle();
  }

  /** Stream H: using the stall opens the store (by day), using the bench opens its screen unless a potion was just picked up. */
  private onTowerEvents(events: GameEvent[]): void {
    if (this.overlays.open) return;
    for (const e of eventsOf(events, 'interact')) {
      if (e.use === 'store') {
        if (storeOpen(this.world)) this.menus.open('store');
        else this.toasts.push({ text: 'The store is shut for the night.', t: 0 });
      } else if (e.use === ORDERS_USE) {
        if (ordersOpen(this.world)) this.menus.open('orders');
        else this.toasts.push({ text: smithGone(this.world) ? 'Nobody takes orders now.' : 'Isolde takes orders by day.', t: 0 });
      } else if (e.use === 'bench' && !events.some(x => x.type === 'brew-collected')) {
        this.menus.open('bench');
      } else if (e.target.kind === 'prop') {
        // a feature's own: the growing town's load of stone and its travellers
        for (const v of this.views) v.used?.(this.world, e.use, e.target.id, this.hands);
      }
    }
  }

  /** Where the camera looks: at the mage, or some of the way to what a feature wants seen (the tower's top as a floor rises). */
  private gazed(): { x: number; y: number; past?: number } {
    const m = this.world.mage;
    for (const v of this.views) { const g = v.gaze?.(); if (g) return { x: m.x + (g.x - m.x) * g.k, y: m.y + (g.y - m.y) * g.k, past: (g.past ?? 0) * g.k }; }
    return m;
  }

  /** The top-left corner of the screen in map pixels: centred on the mage, stopped at the map's edges. An area smaller than the screen (the tower's room) is centred, sideways on the screen and up and down in the space above the bars at the bottom, so they do not cover its door. On a hill it stands higher by as much as the ground there does. */
  private camera(): { x: number; y: number } {
    const area = areaHere(this.world), m = this.gazed();
    const clamp = (v: number, max: number, taken = 0): number => Math.round(max < 0 ? Math.min(0, (max + taken) / 2) : Math.max(0, Math.min(max, v)));
    // (a feature may have it look a little past the top edge, at something that tall)
    const past = 'past' in m ? Math.max(0, Math.min(m.past ?? 0, H / 2 - m.y)) : 0;
    // (and so near a tall edge: the further up the map he comes, the more of it is seen, until he is as far up as the middle of the screen)
    const tall = area.skyline ?? 0, over = Math.round(Math.max(past, Math.min(tall, (H / 2 + tall * 2 - m.y) / 2)));
    return { x: clamp(m.x - view.w / 2, areaW(area) - view.w), y: clamp(m.y - H / 2, areaH(area) - H, BOTTOM_BARS) - over - Math.round(heightAt(area, m.x, m.y)) };
  }

  /** How much closer than outdoors the camera stands in the area he is in: more than 1 in a room. */
  private roomZoom(): number {
    return isIndoors(this.world.mage.area) ? Math.max(1, Math.min(ROOM_ZOOM, view.w / (areaW(areaHere(this.world)) + 40))) : 1;
  }

  /** What the stage's camera does for a cutscene's shot: the view of play (`rest`: its corner and zoom) blended into it as far as the scene has left play. */
  private filmed(cut: Cut, rest: { x: number; y: number; zoom: number }): { x: number; y: number; zoom: number; lens: { pitch: number; turn: number; rest: number } } {
    const { shot, away: k } = cut, mix = (a: number, b: number): number => a + (b - a) * k;
    const zoom = rest.zoom * Math.pow(shot.zoom, k), w = view.w / zoom, h = H / zoom;
    // the talk box covers the foot of the screen, so what a shot looks at is held in the middle of what is left above it
    const x = mix(rest.x + view.w / rest.zoom / 2, shot.x), y = mix(rest.y + H / rest.zoom / 2, shot.y - heightAt(areaHere(this.world), shot.x, shot.y) + (H - talkBox().y) / 2 / zoom);
    return { x: x - w / 2, y: y - h / 2, zoom, lens: { pitch: mix(PITCH, shot.pitch), turn: shot.turn * k, rest: rest.zoom } };
  }

  draw(c: Ctx): void {
    const over = this.overlays.top;
    if (over?.covers) { over.draw(c); return; }
    // the world goes onto the HD stage, lit there for the hour
    this.onStage = this.drawStage(c, this.camera(), false);
    if (this.fade > 0) {
      c.fillStyle = `rgba(0, 0, 0, ${this.fade / FADE_STEPS})`;
      c.fillRect(0, 0, view.w, H);
    }
    // a cutscene has the screen to itself
    if (!this.cut) {
      this.drawHudPictures(c);
    }
    this.drawIris(c);
    this.overlays.draw(c);
  }

  /** The HUD's pictures. Each part says its name as it is drawn (hudParts.ts), and its words come in drawHudWords under the same name. */
  drawHudPictures(c: Ctx): void {
    const world = this.world, quest = questBox(c, world, this.quests);
    if (!this.overlays.open) drawStoryEdge(c, world, this.camera(), r => hudCovers(world, quest, r, this.views.map(f => f.hudRoom?.(world) ?? null))); // K: the way to what the story points at
    drawHud(c, world);
    drawClock(c, world);
    drawQuest(c, world, this.quests);
    drawNightHud(c, world); // I
    for (const f of this.views) f.hud?.(c, world);
  }

  /** The HUD's words, drawn over its pictures at the screen's own size. */
  drawHudWords(c: Ctx): void {
    const world = this.world;
    drawHudText(c, world, this.news);
    drawToasts(c, this.toasts, Math.max(clockBottom(), leftBottom(world), ...[questBox(c, world, this.quests), nightPanels(world), ...this.views.map(f => f.hudRoom?.(world) ?? null)].map(b => (b ? b.y + b.h : 0))));
    drawClockText(c, world);
    drawNightText(c, world);
    drawQuestText(c, world, this.quests);
    for (const f of this.views) f.hudText?.(c, world);
    drawFloatHints(c, world);
  }

  /** The circle closing on him on his way through an exit, or opening on him after it: black over the world and the HUD around the middle of his body. */
  private drawIris(c: Ctx): void {
    const iris = this.irisNow();
    if (iris) drawIris(c, iris.x, iris.y, iris.r, view.w, H);
  }

  /** Where the transition's circle is on the screen and how wide, in game pixels, or null when there is none. */
  private irisNow(): { x: number; y: number; r: number } | null {
    const world = this.world;
    if (world.crossing <= 0 && this.iris <= 0) return null;
    const m = onStairs(world) ?? { ...world.mage, h: 0 }, cam = this.camera();
    const at = this.onStage ? this.hdView.spot(m.x, m.y, Math.max(IRIS_LOW, m.h + IRIS_UP)) : { x: m.x - cam.x, y: m.y - cam.y - IRIS_UP };
    const r = irisRadius(world.crossing, this.iris, irisFull(at.x, at.y, view.w, H), this.onStage ? this.hdView.scale : 1);
    return r === null ? null : { x: Math.round(at.x), y: Math.round(at.y), r };
  }

  /**
   * Hold the steady toon effects for another step (particleFx.ts): what burns, smokes or drips on the props here
   * (propFx.ts, a floating piece where it floats), a brew on the bench, frost on slowed monsters, globs in flight,
   * the pillars of a wall spell.
   * Held from the step, not the draw, so they run the same when steps go by undrawn (the dev tools' scripts).
   */
  private holdSteady(): void {
    const world = this.world, held = world.tower.held?.prop, lift = floatLift(world);
    const props = this.propsHere().map(p => (p.id === held ? { ...p, y: p.y - lift } : p));
    for (const p of props) propFx(this.particles, p, this.propSprite(p));
    brewFx(this.particles, world, props);
    slowedFx(this.particles, world);
    moatFx(this.particles, world);
    statesFx(this.particles, world);
    spitFx(this.particles, world);
    this.particles.pillars(world);
    this.weather.step(world);
    for (const v of this.views) v.step(world, this.particles);
  }

  /** The props of the area he is in, with the piece of furniture he is floating over the square of floor it would be set down on. */
  private propsHere(): Prop[] {
    const props = areaHere(this.world).props, up = floating(this.world);
    return up ? [...props, up] : props;
  }

  /** The world on the HD stage, lit for its hour. The title screen shows the town with this, sharp around the middle of the screen (`wide`). False if nothing was shown. */
  drawStage(c: Ctx, cam: { x: number; y: number }, wide = true): boolean {
    return hdFor(c) && this.drawWorldHd(c, cam, wide ? { x: cam.x + view.w / 2, y: cam.y + H * 0.6 } : undefined);
  }

  /**
   * The area and everything in it, shown on the HD stage (hdView.ts): the ground as a plane, everything standing
   * on it as an upright card, the effects on sheets, with lights for the lamps, fires, windows and spells. The
   * flat layer is left clear where the stage shows through. Returns false if there is no picture of the ground.
   */
  private drawWorldHd(c: Ctx, flat: { x: number; y: number }, look?: { x: number; y: number }): boolean {
    const world = this.world, area = areaHere(world), kick = this.feel.offset(), v = this.hdView;
    const ground = this.ground.of(area);
    if (!ground) return false;
    const indoors = isIndoors(world.mage.area), plain = look ? 1 : this.roomZoom();
    // a room is small: the camera comes in so it fills the screen, and follows him up and down it, and up its stairs until his hat clears the top of the screen
    const climb = onStairs(world), up = climb ? Math.round(CLIMB_CAM * Math.max(0, climb.end) * climbed(climb.way)) : 0;
    const vw = view.w / plain, vh = H / plain, cut = look ? null : this.cut;
    const rest = plain === 1 ? flat : { x: Math.round((areaW(area) - vw) / 2), y: Math.round(Math.max(-8, Math.min(areaH(area) - vh + BOTTOM_BARS / plain, world.mage.y - vh * 0.5)) - up) };
    const film = cut ? this.filmed(cut, { ...rest, zoom: plain }) : null, near = film ?? rest, zoom = film?.zoom ?? plain;
    // the mine is lit as the dead of night whatever the hour, by the glow of his staff and the crystals in its walls
    const cave = isDark(world.mage.area);
    const cam = { x: near.x - kick.x, y: near.y - kick.y }, minutes = cave ? CAVE_CLOCK : world.time.minutes, night = isIndoors(world.mage.area) ? 0.6 : nightOf(minutes);
    const at = look ?? world.mage, k = cut?.away ?? 0, focus = cut ? { x: at.x + (cut.shot.x - at.x) * k, y: at.y + (cut.shot.y - at.y) * k } : at, air = world.step + this.cutSteps;
    v.begin(area, cam, ground, minutes, air, { x: focus.x, y: focus.y }, indoors, zoom, film?.lens);
    const r = v.covered;
    v.lit(g => {
      this.ground.waves(g, area, { x: r.x, y: r.y }, r.w, r.h, air);
      this.landGround.draw(g, world, r);
      drawPlots(g, world, world.mage.area, this.groundHere());
      drawDefensesGround(g, world);
      drawRemains(g, this.remains);
      drawFloatFloor(g, world); // the room's grid and the square a floating piece of furniture would take
    });
    v.shining(g => { if (!cut && !look) drawRaidWays(g, world, r); drawPlaceGhost(g, world); if (!cut?.vision) drawWarnings(g, world); drawLock(g, world); drawFx(g, this.fx, 'behind'); });
    const box = (t: { x: number; y: number }, w = 128, h = 136): { x: number; y: number; w: number; h: number } => ({ x: Math.round(t.x) - w / 2, y: Math.round(t.y) - h + 24, w, h });
    const held = world.tower.held?.prop, lift = floatLift(world);
    const warm = this.warmFor === area; this.warmFor = area;
    // the props that stand still are the still scenery: sent to the graphics card once, and again only when one changes
    const stills = this.stills, moving: Prop[] = [];
    stills.length = 0;
    for (const p of [...this.propsHere(), ...cropProps(world, world.mage.area)]) {
      if (inGround(this.propSprite(p))) continue; // painted with the ground, above
      if (p.id === held || this.views.some(f => f.busy?.(p)) || this.timber.pose(world, world.mage.area, p)) { moving.push(p); continue; }
      v.still(p.id, this.propSprite(p), p.x, p.y, p.course);
      stills.push(p);
    }
    if (v.stale) v.scenery(() => { this.stillIds.length = 0; for (const p of stills) this.stillIds.push(this.propShape(p)); });
    stills.forEach((p, i) => this.propLights(p, night, this.stillIds[i] ?? 0));
    const ghost = cut?.ghost, actors = ghost?.actor ? stateHere(world).actors.filter(a => a.id !== ghost.actor) : stateHere(world).actors;
    const things: Array<Prop | Actor | Placed> = [...moving, ...actors, world.mage, ...wardsStanding(world), ...(cut?.extras ?? [])];
    for (const t of things) {
      // only what the sheets cover can be seen. On the first frame in an area everything is drawn, so every sprite is on the
      // atlas before he walks: a sprite first met mid-dash would be prepared and sent then, and the frame would be late
      if (warm && (t.x < r.x - 160 || t.x > r.x + r.w + 160 || t.y < r.y - 40 || t.y > r.y + r.h + 380)) continue;
      if ('ward' in t) wardHd(v, world, t);
      else if (t === world.mage) {
        if (cut?.vision) continue;
        // on an exit's stairs he is drawn where they have taken him, walking, though his place in the World is still their foot
        // (his feet always land on a whole pixel, as the camera does, or he would tremble against the moving room)
        const stairs = climb, row = Math.round(stairs?.y ?? 0), m = stairs ? { ...world.mage, x: stairs.x, y: row, dir: stairs.dir, t: stairs.t, state: stairs.walking ? 'walk' as const : 'idle' as const } : world.mage, seen = stairs ? { ...world, mage: m } : world;
        v.drawn(box(m), m.y, g => this.feel.actor(g, m, q => drawMage(q, seen, this)), { shadow: g => drawMage(g, seen, this), ...(stairs ? { lift: row - Math.round(stairs.y - stairs.h) } : { blob: m.feet.halfW }) });
      }
      else if ('sprite' in t) this.propHd(t, night, t.id === held ? lift : 0);
      else if (t.kind === 'monster') {
        // (one that is only in a cutscene has no signs over its head)
        v.drawn(box(t), t.y, g => { if (cut?.vision || cut?.extras.includes(t)) drawMonsterBody(g, world, t, Math.round(t.x), Math.round(t.y)); else drawMonster(g, world, t, this.feel); }, { shadow: g => drawMonsterBody(g, world, t, Math.round(t.x), Math.round(t.y)), blob: t.feet.halfW });
        // its lantern's light, out while a soaking has it doused
        if (t.row === 'lantern-shade' && !(dousable(t.row) && stateOf(world, t.id) === 'wet')) v.light(t.x, t.y, 22, 90, 0.75, 0.5, 1.1);
      }
      else if (isDefenseActor(t)) this.barriers.draw(v, t, this.feel);
      else if (isPillar(t)) continue; // a wall spell's pillar is all toon particles (particleFx.ts, `pillars`)
      else if (t.kind === 'obstacle') v.drawn(box(t, 192), t.y, g => this.feel.actor(g, t, q => drawObstacle(q, t)), { shadow: g => drawObstacleBody(g, t) });
      else {
        // (nobody talks with their mouth full)
        const who = cut?.speaking === t.id ? { ...t, state: 'idle' } : t, clock = this.cutSteps;
        v.drawn(box(t), t.y, g => this.feel.actor(g, t, q => drawStandee(q, who, clock)), { shadow: g => drawBody(g, who, clock), blob: t.feet.halfW });
      }
    }
    // someone who is only a memory, in a scene of their own (the last mage at one of her old spells): so she throws no shadow and lights the ground a little
    // (one who is really there is drawn as anybody is, only talking)
    if (ghost?.actor) v.drawn(box(ghost), ghost.y, g => ghost.draw(g, ghost), { shadow: true });
    else if (ghost && ghost.shown > 0) {
      v.drawn(box(ghost), ghost.y + 2, g => ghost.draw(g, ghost), { glow: 0.85 });
      v.light(ghost.x, ghost.y + 10, 22, 80, 0.35 * ghost.shown, 0.6 * ghost.shown, 0.95 * ghost.shown);
    }
    drawDropsHd(v, world);
    for (const f of this.views) { f.lights?.(v, world); f.stage?.(v, world); }
    if (cave) {
      const k = 1 + 0.04 * Math.sin(world.step * 0.21);
      v.light(world.mage.x, world.mage.y + 6, STAFF_GLOW_H, 190, 1.25 * k, 1.0 * k, 0.7 * k);
    }
    // the marks over heads and over the board stand up as cards just in front of what they mark, shining by themselves
    // (a cutscene has none: they are the player's)
    if (!cut) for (const m of [...requestMarks(world), ...storyMarks(world), ...this.views.flatMap(f => f.marks(world))]) { const half = Math.max(MARK_HALF, m.half ?? 0); v.drawn({ x: m.x - half, y: m.y - 232, w: half * 2, h: 240 }, m.y + MARK_FRONT, m.draw, { glow: 1 }); }
    v.front(g => {
      drawFx(g, this.fx, 'front');
      if (DEV_TOOLS && (this.showDebug || this.showBoxes)) drawDevBoxes(g, world);
      if (DEV_TOOLS && this.showArea) drawSpellArea(g, world, this.showArea);
    });
    // the toon particles, among everything else, with the light they give
    this.particles.draw(v);
    this.land.draw(v, world);
    this.weather.draw(v, world);
    v.air = this.weather.air;
    v.end(minutes, cam);
    c.clearRect(0, 0, view.w, H);
    this.weather.veil(c, { x: (focus.x - cam.x) * zoom, y: (focus.y - 14 - heightAt(area, focus.x, focus.y) - cam.y) * zoom }, skyColour(minutes));
    return true;
  }

  /**
   * One prop on the HD stage, in the shape shapes.json gives its sprite: a model, a box fitted to it, an upright
   * card, or lying flat. With the light it gives if it is a lamp, a fire or a house at night. `up` holds it off the ground.
   */
  private propHd(p: Prop, night: number, up = 0): void {
    const world = this.world, pose = this.timber.pose(world, world.mage.area, p);
    if (pose) this.timberHd(p, pose);
    else if (this.views.some(f => f.busy?.(p) && f.draw?.(this.hdView, p, this.propSprite(p)))) return;
    else this.propLights(p, night, this.propShape(p, up));
  }

  /** A tree being cut: its model with the cuts in its trunk, rocking at each one, then hinging over above the stump and dissolving where it lies; or, with no model, its picture. */
  private timberHd(p: Prop, pose: NonNullable<ReturnType<TimberView['pose']>>): void {
    const v = this.hdView, path = this.propSprite(p), model = path ? modelFor(path, p.id) : undefined, stump = modelOf(pose.stump);
    if (!path) return;
    if (model && stump) {
      const hinge = hingeOf(path) ?? 12, c = Math.cos(pose.lean), s = Math.sin(pose.lean) * pose.side;
      const turn = (q: V): V => (q[2] <= hinge ? q : [q[0] * c + (q[2] - hinge) * s, q[1], Math.max(pose.down ? 1.5 : -99, hinge + (q[2] - hinge) * c - q[0] * s)]);
      if (pose.down) v.model(pose.stump, p.x, p.y, stump);
      if (pose.fade < 1) v.model(path, p.x, p.y, model, { tex: pose.tex, turn: pose.lean ? turn : undefined, still: true, fade: pose.fade });
      return;
    }
    v.drawn({ x: Math.round(p.x) - 128, y: Math.round(p.y) - 168, w: 256, h: 192 }, p.y, g => this.feel.actor(g, p, q => this.drawProp(q, p)), { shadow: true });
  }

  /**
   * A prop's shape on the HD stage, as shapes.json gives its sprite: a model, a box fitted to it, an upright card, or
   * lying flat, with the dark where it meets the ground. Nothing in it changes from frame to frame (a prop that stands
   * still is drawn once into the still scenery with it). `up` holds it off the ground. Gives its model's ink id, or 0.
   */
  private propShape(p: Prop, up = 0): number {
    const v = this.hdView, path = this.propSprite(p);
    if (!path) return 0;
    const kind = shapeOf(path).shape, flatProp = kind === 'flat', model = modelFor(path, p.id, p.course);
    let id = 0;
    if (model) id = v.model(path, p.x, p.y, model, { lift: up });
    else {
      const lit = /lantern-lit|forge-hot|hearth\.png/.test(path);
      const sway = /tree|pine|bush|flowers|dune-grass|hay|weeds/.test(path) ? (/tree|pine/.test(path) ? 1.3 : 0.6) : 0;
      // a picture that hangs above its ground line (a piece on the tower's spire) is held up by the gap under it, or
      // the card would stand it on the ground
      const above = flatProp ? 0 : Math.max(0, p.foot.y - p.h);
      v.sprite(path, p.x - p.foot.x, p.y - p.foot.y + above, flatProp ? p.y - p.foot.y - 4 : p.y, { shadow: kind === 'card', sway, glow: lit ? 0.5 : 0, lift: up + above });
    }
    // where it meets the ground: dark under the whole footprint of something big, a soft oval under something small
    if (kind !== 'flat' && kind !== 'decal' && p.solid && !up) {
      if (p.solid.halfW >= 20) v.contact(p.x - p.solid.halfW - 4, p.y - p.solid.up - 3, p.x + p.solid.halfW + 4, p.y + p.solid.down + 6);
      else v.blob(p.x, p.y - (p.solid.up - p.solid.down) / 4, p.solid.halfW);
    }
    return id;
  }

  /**
   * What a prop adds each frame on top of its shape: the light it gives if it is a lamp, a fire or a house at night,
   * its lit windows (`id` is its model's ink id) and what plays over it in the tower's room. What burns, smokes or
   * drips on it is held from the step (holdSteady).
   */
  private propLights(p: Prop, night: number, id: number): void {
    const v = this.hdView, world = this.world, path = this.propSprite(p);
    if (!path) return;
    const model = shapeOf(path).shape === 'model' ? modelFor(path, p.id) : undefined;
    if (model && model.windows.length) {
      v.windows(path, p.x, p.y, model, night, id);
      // the light of its windows spills out in front
      if (night > 0.05 && model.windows.length > 1) v.light(p.x, p.y + 18, 24, 150, 0.8 * night, 0.57 * night, 0.28 * night);
    }
    // what plays over a prop of the tower's room: the sky in the windows on the back wall, the fire in the fireplace
    if (p.id === ROOM_PROP) {
      // a room is lit by what is in it: daylight (or the moon) falls in a pool under each window
      const dusk = nightOf(world.time.minutes), day = 1 - dusk;
      const { at, wide, k } = daylight(world);
      for (const x of at) v.light(x, 104, 26, wide, k * (0.75 * day + 0.16 * dusk), k * (0.7 * day + 0.2 * dusk), k * (0.56 * day + 0.36 * dusk));
    } else if (p.id === 'fireplace') {
      // and by the fire, which carries the room after dark
      const k = (0.75 + 0.5 * nightOf(world.time.minutes)) * (1 + 0.08 * Math.sin(world.step * 0.31) + 0.05 * Math.sin(world.step * 0.83));
      v.light(p.x, p.y + 16, 16, 170, 1.5 * k, 0.78 * k, 0.3 * k, { x: p.x, y: p.y, r: 36 });
      v.halo(p.x, p.y + 2, 18, 24, 0.7 * k, 0.32 * k, 0.1 * k);
    } else if (p.id === 'stove') {
      // so by the workshop's stove, which is smaller
      const k = (0.6 + 0.6 * nightOf(world.time.minutes)) * (1 + 0.08 * Math.sin(world.step * 0.29) + 0.05 * Math.sin(world.step * 0.79));
      v.light(p.x - 14, p.y + 40, 34, 210, 1.15 * k, 0.68 * k, 0.32 * k, { x: p.x, y: p.y, r: 26 });
      v.halo(p.x, p.y + 2, 14, 18, 0.6 * k, 0.28 * k, 0.1 * k);
    } else if (p.upgrade === 'crystal' && world.mage.area === 'tower') {
      // the mana crystal on its stand gives off a soft violet light, slowly breathing
      const k = 0.9 + 0.1 * Math.sin(world.step * 0.05);
      v.light(p.x, p.y + 6, 30, 70, 0.75 * k, 0.35 * k, 1.1 * k);
    } else if (p.id === 'stormglass') {
      // the stormglass lights the top floor after dark, slowly breathing too
      const k = (0.25 + 0.75 * nightOf(world.time.minutes)) * (0.92 + 0.08 * Math.sin(world.step * 0.04));
      v.light(p.x, p.y + 12, 34, 130, 0.75 * k, 0.8 * k, 1.05 * k, { x: p.x, y: p.y, r: 30 });
    }
    if (p.id === ROOM_PROP) v.drawn({ x: 0, y: 0, w: p.w, h: 64 }, 64.4, g => drawOnProp(g, world, p), { glow: 0.7 });
    const flick = 1 + 0.08 * Math.sin(world.step * 0.31 + p.x) + 0.05 * Math.sin(world.step * 0.83 + p.y);
    if (/lamp\.png|lantern-lit/.test(path) && night > 0.05) {
      const k = night * flick, top = p.foot.y - 8;
      v.light(p.x, p.y + 6, top, 190, 1.55 * k, 1.04 * k, 0.46 * k, { x: p.x, y: p.y, r: 12 });
      v.halo(p.x, p.y + 1, top, 22, 0.6 * k, 0.4 * k, 0.17 * k);
      v.halo(p.x, p.y + 1, top, 6, 1.2 * k, 1.0 * k, 0.6 * k);
    } else if (/forge-hot|hearth\.png/.test(path)) {
      const k = (0.45 + 0.55 * night) * flick;
      v.light(p.x, p.y + 6, 14, 120, 1.5 * k, 0.75 * k, 0.3 * k, night > 0.05 ? { x: p.x, y: p.y, r: 28 } : undefined);
      v.halo(p.x, p.y + 1, 16, 26, 0.7 * k, 0.32 * k, 0.1 * k);
    } else if (path === 'props/mine-mouth.png' && night > 0.05) {
      // the lantern hanging from the timbers of the mine's mouth
      const k = night * flick, x = p.x + 20, h = 37;
      v.light(x, p.y + 12, h, 150, 1.35 * k, 0.88 * k, 0.38 * k);
      v.halo(x, p.y + 6, h, 18, 0.6 * k, 0.4 * k, 0.17 * k);
      v.halo(x, p.y + 6, h, 5, 1.1 * k, 0.9 * k, 0.5 * k);
    } else if (path.startsWith('props/mine-crystal')) {
      // a crystal in the mine glows a cold blue, slowly breathing
      const k = 0.85 + 0.15 * Math.sin(world.step * 0.04 + p.x);
      v.light(p.x, p.y + 4, 14, 80, 0.35 * k, 0.7 * k, 1.25 * k);
    } else if (!model && p.solid && p.solid.halfW >= 60 && night > 0.05) {
      // a house at night: the light of its windows spills out at the door
      v.light(p.x, p.y + 14, 20, 130, 0.75 * night, 0.55 * night, 0.28 * night);
    }
  }

  /** Everybody here who may say something over their head (remarks.ts). */
  private speakers(): Array<Pick<Actor, 'id' | 'x' | 'y'>> {
    return [...stateHere(this.world).actors, ...this.views.flatMap(f => f.speakers?.(this.world) ?? [])];
  }

  /** Is this one of them, and their words over their head, on the screen? */
  private inView(who: string): boolean {
    const a = this.speakers().find(s => s.id === who);
    return !!a && overHead(a, this.camera(), this.onStage ? this.hdView.at : undefined).seen;
  }

  drawText(c: Ctx): void {
    if (this.overlays.top?.covers) { this.overlays.drawText(c); return; }
    const at = this.onStage ? this.hdView.at : undefined;
    if (!this.cut?.vision) this.feel.drawText(c, this.camera(), at);
    if (this.overlays.open) this.overlays.drawText(c);
    else {
      // the transition's circle covers the HUD, so its words show only inside the circle too
      const iris = this.irisNow();
      if (iris) { c.save(); c.beginPath(); c.arc(iris.x, iris.y, iris.r, 0, Math.PI * 2); c.clip(); }
      drawNotesText(c, this.notes, this.camera(), at); this.drawHudWords(c);
      // last, so that a message box near the side of the screen covers the HUD's words with the HUD
      drawRemarks(c, this.remarks, this.speakers(), this.camera(), at);
      if (iris) c.restore();
    }
    if (this.showDebug) devSeam.debugText?.(c, this);
  }

  /** Dev tools: the whole of the area the mage is in, ground and props, onto a canvas the size of the area. */
  drawAreaMap(c: Ctx): void {
    const area = areaHere(this.world);
    this.drawGround(c, { x: 0, y: 0 }, areaW(area), areaH(area));
    drawPlots(c, this.world, area.id, this.groundHere());
    for (const p of [...area.props, ...cropProps(this.world, area.id)].sort((a, b) => a.y - b.y)) {
      if (inGround(this.propSprite(p))) continue;
      this.drawProp(c, p); drawOnProp(c, this.world, p, area.id);
    }
  }

  /** The ground under a w by h window whose top-left corner is at `cam`, from the picture kept of the area's ground (groundView.ts). */
  private drawGround(c: Ctx, cam: { x: number; y: number }, w: number, h: number): void {
    this.ground.draw(c, areaHere(this.world), cam, w, h);
    this.ground.waves(c, areaHere(this.world), cam, w, h, this.world.step);
  }

  /** A prop standing on the ground: a tree that has been cut, is falling or is a stump is the timber view's to draw; anything else is one picture. */
  private drawProp(c: Ctx, p: Prop, up = 0): void {
    if (!this.timber.draw(c, this.world, this.world.mage.area, p)) sprite(c, this.propSprite(p), p.x - p.foot.x, p.y - p.foot.y - up);
  }

  /** A gathering spot shows its plant, or what is left while it grows back; a crop (gardenView.ts) comes with its own. Anything else has one sprite. */
  /** The props here painted into the ground (shapes.ts `ground`), each with the sprite it shows now. */
  private groundHere(): Array<{ prop: Prop; sprite: string }> {
    const out: Array<{ prop: Prop; sprite: string }> = [];
    for (const prop of this.propsHere()) { const sprite = this.propSprite(prop); if (inGround(sprite)) out.push({ prop, sprite }); }
    return out;
  }

  private propSprite(p: Prop): string {
    if (p.use === 'bench') return benchSprite(this.world, p);
    if (p.upgrade) return hasUpgrade(this.world, p.upgrade) ? p.sprite : '';
    if (!p.plant) return stagedSprite(this.world, this.world.mage.area, p);
    const row = plantRow(p.plant);
    return ripe(this.world, this.world.mage.area, p) ? row.sprite : row.picked;
  }
}
