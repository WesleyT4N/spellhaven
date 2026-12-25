// The play scene: the area the mage is in, drawn with a camera that follows him, under the HUD and any open
// overlays. It owns the World and is the only thing that steps it. Each step it reads the controls, steps the
// World (unless an overlay is open), and turns the events that come back into effects and sounds.
import { view, H, type Ctx } from '../engine/gfx';
import { DEV_TOOLS } from '../flags';
import type { Actor } from '../game/actors';
import { IDLE, type Act, type Intent } from '../game/intent';
import type { Shape } from '../game/data/spells';
import { storeOpen } from '../game/store';
import { eventsOf, type GameEvent } from '../game/events';
import { DEFENSES_UNLOCK, nightAhead } from '../game/defense';
import { onStairs } from '../game/crossing';
import { liveSteps } from '../game/hitFeel';
import { skillPoints, unlocked } from '../game/progress';
import { omenCard } from '../game/data/story';
import { line } from '../game/script';
import { closesWeek, weekOf } from '../game/calendar';
import { BED_USE, canRest } from '../game/time';
import type { Cut, Film } from './overlays/cutscene';
import { newGame, stepWorld, type World } from '../game/world';
import { stateHere } from '../game/here';
import { touchActive } from '../engine/input';
import { readControls, type Controls } from './controls';
import { clearShown, fanShown, mainButtonUse } from './touch';
import { clockBottom, drawClock, drawClockText } from './day';
import { leftBottom, rowShapes } from './layout';
import { nightPanels, drawNightHud, drawNightText } from './defenseView';
import { drawHud, drawHudText } from './hud';
import { drawNotesText } from './notes';
import { drawRemarks, overHead, say } from './remarks';
import { drawFloatHints } from './furnitureView';
import { BagOverlay } from './overlays/bag';
import { BenchOverlay } from './overlays/bench';
import { StoreOverlay } from './overlays/store';
import { OrdersOverlay } from './overlays/orders';
import { ORDERS_USE, ordersOpen, smithGone } from '../game/upgrades';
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
import { drawStoryEdge } from './storyView';
import { drawQuest, drawQuestText, questBox, QuestTracker } from './questView';
import { devSeam } from './devSeam';
import { saveGame } from './saving';
import { toTitle, type Scene } from './scene';
import { BoardOverlay } from './overlays/board';
import { QuestLogOverlay } from './overlays/requests';
import { TalkOverlay } from './overlays/talk';
import { requestTitle } from './requestView';
import { talkTag } from './requestText';
import { SoundDirector } from './sound';
import { fitShots, playCorner } from './playCamera';
import { filmPage, gatePage, memoryPage, openingPage, roomPage } from './storyPages';
import { drawIris, irisFull, irisRadius, IRIS_OPEN_STEPS } from './iris';
import type { Hands } from '../features/kinds';
import { VisionOverlay, type Vision } from './overlays/vision';
import { WorldLooks, type Around } from './worldLooks';
import { WorldStage } from './worldStage';

/** How many steps the screen takes to come up from black after a rest. */
const FADE_STEPS = 24;

/** How far above his feet the middle of the transition's circle is: about the middle of his body. */
const IRIS_UP = 15;
/** The lowest that middle goes, from the floor: gone down a stairwell, only his hat is left to close on. */
const IRIS_LOW = 2;

export class PlayScene implements Scene {
  world: World;
  /** What plays in the world beside it: effects, notes, remarks, the domes and so on (worldLooks.ts). */
  readonly looks = new WorldLooks();
  /** The HD stage the world is shown on (worldStage.ts). */
  readonly stage = new WorldStage(this.looks);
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
  /** Plays the sounds and music for what happens. Not part of the World. */
  sound = new SoundDirector();
  /** The last few events, newest last, for the dev overlay and the dev hook. */
  recent: Array<{ step: number; event: GameEvent }> = [];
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
  /** Something a menu asked the rules for (a trade, a brew, eating): it goes on the next step's intent. */
  private pendingAct: Act | null = null;
  /** How the defense night went, kept from its last moment for the morning's summary. */
  private lastNight: Extract<GameEvent, { type: 'night-ended' }> | null = null;
  /** Menus call this to ask the rules for something. */
  readonly ask = (act: Act): void => { this.pendingAct = act; };
  /** What plays in the world may ask who is on the screen, and make a sound of its own. */
  private readonly around: Around = { inView: who => this.inView(who), play: sound => this.sound.play(sound) };
  /** What a feature's view may do when the mage uses one of its props. */
  private readonly hands: Hands = { open: o => this.overlays.push(o), ask: this.ask, say: (who, text) => say(this.looks.remarks, who, text) };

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
    this.cut = null; this.pendingAct = null; this.lastNight = null;
    this.looks.clear(); this.stage.clear();
    this.toasts.length = 0; this.recent.length = 0;
    this.fade = 0; this.iris = 0; this.cutSteps = 0;
    this.quests = new QuestTracker(); this.news = new HudNews();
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
      if (this.cut) { this.cutSteps++; this.looks.burnOn(this.world); }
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
    this.onEvents(events);
    this.news.step(events);
    this.looks.step(this.world, { dx: this.world.mage.x - mx, dy: this.world.mage.y - my, frozen: liveSteps(this.world) === live, crossing }, this.around);
    for (const v of this.looks.views) {
      const memory = this.overlays.open ? null : v.takeMemory();
      if (memory) this.overlays.push(memoryPage(this, memory));
    }
    for (const v of this.looks.views) {
      const film = this.overlays.open ? null : v.takeFilm?.();
      if (film) this.film(film);
    }
    for (const v of this.looks.views) {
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
    const opening = !this.opened && s.beat === 'arrive' && this.world.step === 0 ? openingPage(this) : null;
    if (opening) this.overlays.push(opening);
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

  /** React to what the rules reported. Each stream adds its own line (notes, opening an overlay). */
  private onEvents(events: GameEvent[]): void {
    this.looks.onEvents(events, this.world);
    this.sound.afterStep(this.world, events);
    toastsFromEvents(this.toasts, events);
    // the quest tracker's seal on a story goal just done rings like a request done (a request's own event already does)
    if (this.quests.update(this.world, events) === 'story') this.sound.play('request-done');
    // in a new area the circle that closed on him opens again
    if (events.some(e => e.type === 'area-changed')) this.iris = IRIS_OPEN_STEPS;
    for (const e of eventsOf(events, 'talk')) this.overlays.push(new TalkOverlay(this.world, e.villager, e.line, e.request && e.about ? talkTag(e.about, requestTitle(e.request)) : undefined, e.more ? [...e.more] : [])); // C
    for (const e of eventsOf(events, 'story-card')) { const page = roomPage(this, e.card, ['bench', 'bed']); if (page) this.overlays.push(page); } // K
    // G: using the board opens it
    if (events.some(e => e.type === 'interact' && e.use === 'board')) this.menus.open('board');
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
        this.fade = 0; this.iris = 0;
        // K: the defense night closes a week: the week's page lies under the night's, so it is read after it
        const week = closesWeek(e.day) && (e.reason === 'defended' || e.reason === 'overrun' || e.reason === 'dawn');
        if (week) this.overlays.push(new WeekSummaryOverlay(this.world, weekOf(e.day), e.reason !== 'overrun'));
        this.overlays.push(new DaySummaryOverlay(e, this.world, this.lastNight?.day === e.day ? this.lastNight : null, week ? line('screen.week.open') : undefined));
        this.lastNight = null;
      }
      if (e.type === 'day-started') this.save();
      if (e.type === 'rested') this.fade = FADE_STEPS;
      if (e.type === 'night-omen') {
        // the morning's sign is read after the day's summary; the other two are looks at the east gate, at once
        const page = e.omen === 'morning' ? roomPage(this, omenCard(e.omen, e.day), ['mat', '']) : gatePage(this, e.omen, e.day);
        if (page) { if (e.omen === 'morning') this.overlays.pushUnder(page); else this.overlays.push(page); }
      }
    }
  }

  /** A scene in which people talk (cutscene.ts), and the page after it. The World comes up out of the dark once all of it is over. */
  private film(film: Film): void {
    const over = (): void => { this.fade = FADE_STEPS; };
    this.overlays.push(filmPage(this, film, film.after ? undefined : over));
    if (film.after) this.overlays.pushUnder(film.after(this, over));
  }

  /** A look in on a stand-in World, shown by a scene of its own (overlays/vision.ts). */
  private lookIn(vision: Vision): VisionOverlay {
    const there = new PlayScene(vision.world, { keep: false });
    return new VisionOverlay(there, { ...vision, shots: fitShots(vision.world, vision.shots) });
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
        for (const v of this.looks.views) v.used?.(this.world, e.use, e.target.id, this.hands);
      }
    }
  }

  /** The top-left corner of the screen in map pixels, out of doors (playCamera.ts). */
  private camera(): { x: number; y: number } { return playCorner(this.world, this.looks.views); }

  draw(c: Ctx): void {
    const over = this.overlays.top;
    if (over?.covers) { over.draw(c); return; }
    // the world goes onto the HD stage, lit there for the hour
    this.onStage = this.stage.draw(c, this.world, this.camera(), { cut: this.cut, cutSteps: this.cutSteps, boxes: this.showDebug || this.showBoxes, shape: this.showArea });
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
    if (!this.overlays.open) drawStoryEdge(c, world, this.camera(), r => hudCovers(world, quest, r, this.looks.views.map(f => f.hudRoom?.(world) ?? null))); // K: the way to what the story points at
    drawHud(c, world);
    drawClock(c, world);
    drawQuest(c, world, this.quests);
    drawNightHud(c, world); // I
    for (const f of this.looks.views) f.hud?.(c, world);
  }

  /** The HUD's words, drawn over its pictures at the screen's own size. */
  drawHudWords(c: Ctx): void {
    const world = this.world;
    drawHudText(c, world, this.news);
    drawToasts(c, this.toasts, Math.max(clockBottom(), leftBottom(world), ...[questBox(c, world, this.quests), nightPanels(world), ...this.looks.views.map(f => f.hudRoom?.(world) ?? null)].map(b => (b ? b.y + b.h : 0))));
    drawClockText(c, world);
    drawNightText(c, world);
    drawQuestText(c, world, this.quests);
    for (const f of this.looks.views) f.hudText?.(c, world);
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
    const at = this.onStage ? this.stage.view.spot(m.x, m.y, Math.max(IRIS_LOW, m.h + IRIS_UP)) : { x: m.x - cam.x, y: m.y - cam.y - IRIS_UP };
    const r = irisRadius(world.crossing, this.iris, irisFull(at.x, at.y, view.w, H), this.onStage ? this.stage.view.scale : 1);
    return r === null ? null : { x: Math.round(at.x), y: Math.round(at.y), r };
  }

  /** The world on the HD stage with nobody playing in it, sharp around the middle of the screen: the town behind the title screen's menu. False if nothing was shown. */
  drawStage(c: Ctx, cam: { x: number; y: number }): boolean {
    return this.stage.draw(c, this.world, cam, { cut: null, cutSteps: this.cutSteps, look: { x: cam.x + view.w / 2, y: cam.y + H * 0.6 } });
  }

  /** Everybody here who may say something over their head (remarks.ts). */
  private speakers(): Array<Pick<Actor, 'id' | 'x' | 'y'>> {
    return [...stateHere(this.world).actors, ...this.looks.views.flatMap(f => f.speakers?.(this.world) ?? [])];
  }

  /** Is this one of them, and their words over their head, on the screen? */
  private inView(who: string): boolean {
    const a = this.speakers().find(s => s.id === who);
    return !!a && overHead(a, this.camera(), this.onStage ? this.stage.view.at : undefined).seen;
  }

  drawText(c: Ctx): void {
    if (this.overlays.top?.covers) { this.overlays.drawText(c); return; }
    const at = this.onStage ? this.stage.view.at : undefined;
    if (!this.cut?.vision) this.looks.feel.drawText(c, this.camera(), at);
    if (this.overlays.open) this.overlays.drawText(c);
    else {
      // the transition's circle covers the HUD, so its words show only inside the circle too
      const iris = this.irisNow();
      if (iris) { c.save(); c.beginPath(); c.arc(iris.x, iris.y, iris.r, 0, Math.PI * 2); c.clip(); }
      drawNotesText(c, this.looks.notes, this.camera(), at); this.drawHudWords(c);
      // last, so that a message box near the side of the screen covers the HUD's words with the HUD
      drawRemarks(c, this.looks.remarks, this.speakers(), this.camera(), at);
      if (iris) c.restore();
    }
    if (this.showDebug) devSeam.debugText?.(c, this);
  }
}
