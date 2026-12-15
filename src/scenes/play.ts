// The play scene: the area the mage is in, drawn with a camera that follows him, under the HUD and any open
// overlays. It owns the World and is the only thing that steps it. Each step it reads the controls, steps the
// World (unless an overlay is open), and turns the events that come back into effects and sounds.
import { sprite, view, H, type Ctx } from '../engine/gfx';
import { describe, formatEvent } from '../dev/ascii';
import { DEV_TOOLS } from '../flags';
import { newActor, vecOf, type Actor } from '../game/actors';
import { areaH, areaW, type Prop } from '../game/area';
import { ripe } from '../game/bag';
import { IDLE, type Act, type Intent } from '../game/intent';
import { storeOpen } from '../game/store';
import { plantRow } from '../game/data/plants';
import { eventsOf, type GameEvent } from '../game/events';
import { followFx, spawnFx, stepFx, type Fx } from '../game/fx';
import { DEFENSES_UNLOCK, isDefenseActor, nightAhead, type Placed } from '../game/defense';
import { liveSteps } from '../game/hitFeel';
import { unlocked } from '../game/progress';
import { CARDS, omenCard } from '../game/data/story';
import { line } from '../game/script';
import { BED_USE, canRest, closesWeek, HOME_AREA, weekOf } from '../game/time';
import { GATES } from '../game/data/waves';
import { CutsceneOverlay, type Cut, type CutActor } from './overlays/cutscene';
import { areaHere, newGame, stateHere, stepWorld, type World } from '../game/world';
import { touchActive } from '../engine/input';
import { drawBody, drawMage, drawStandee } from './characterView';
import { readControls, type Controls } from './controls';
import { clearShown, mainButtonUse } from './touch';
import { drawClock, drawClockText, drawDaylight } from './day';
import { defenseFx, drawDefenseActor, drawPlaceGhost, drawDefensesGround, drawNightHud, drawNightText, drawSlowed, drawWard, wardsStanding } from './defenseView';
import { cropProps, drawPlots } from './gardenView';
import { GroundCache } from './groundView';
import { HitFeelView } from './hitFeelView';
import { floating } from '../game/furniture';
import { drawHud, drawHudText } from './hud';
import { DEV_BOX_LEGEND, drawDevBoxes } from './devBoxes';
import { drawLock, drawMonster, drawMonsterBody, drawRemains, drawSpits, drawWarnings, remainsFromEvents, stepRemains, type Remains } from './monsterView';
import { drawNotes, drawNotesText, notesFromEvents, stepNotes, type Note } from './notes';
import { drawFloatFloor, drawFloatHints, floatLift, ROOM_PROP } from './furnitureView';
import { BagOverlay } from './overlays/bag';
import { BenchOverlay } from './overlays/bench';
import { StoreOverlay } from './overlays/store';
import { OrdersOverlay } from './overlays/orders';
import { hasUpgrade, ORDERS_USE, ordersOpen, smithGone } from '../game/upgrades';
import { benchSprite, drawBench, drawOnProp, drawRoomLight } from './towerView';
import { GrimoireOverlay } from './overlays/grimoire';
import { drawToasts, stepToasts, toastsFromEvents, type Toast } from './toasts';
import { Menus } from './menus';
import { OverlayStack } from './overlays/overlay';
import { DaySummaryOverlay } from './overlays/daySummary';
import { OptionsOverlay } from './overlays/options';
import { PauseOverlay } from './overlays/pause';
import { SleepOverlay } from './overlays/sleep';
import { StoryCardOverlay } from './overlays/card';
import { NameTownOverlay } from './overlays/nameTown';
import { WeekSummaryOverlay } from './overlays/weekSummary';
import { drawObjectiveText, drawStoryEdge, drawStoryMarks } from './storyView';
import { devSeam } from './devSeam';
import { saveGame } from './saving';
import { setScene, type Scene } from './scene';
import { TitleScene } from './title';
import { BoardOverlay, RequestLogOverlay } from './overlays/requests';
import { TalkOverlay } from './overlays/talk';
import { drawObstacle, drawObstacleBody, drawRequestMarks, requestTitle, stagedSprite } from './requestView';
import { talkTag } from './requestText';
import { isIndoors, lightAt, ShadowLayer, throwsShadow } from './shadows';
import { SoundDirector } from './sound';
import { label } from './ui';
import { TimberView } from './timberView';
import { drawFx, fxFromEvents } from './worldFx';

/** How many steps the screen takes to come up from black after walking into another area. */
const FADE_STEPS = 24;

/** How much of the screen's height the rune row and the hotbar take at the bottom. */
const BOTTOM_BARS = 80;

export class PlayScene implements Scene {
  world: World;
  /** Effects playing in the world. Looks only: not part of the World and not saved. */
  fx: Fx[] = [];
  /** Pickup notes floating over the world. Looks only, like fx. */
  notes: Note[] = [];
  /** Steps left of the fade up from black after changing area. */
  fade = 0;
  /** Lines of text shown at the top of the screen for a moment (a fizzle, a new spell). Not saved either. */
  toasts: Toast[] = [];
  overlays = new OverlayStack();
  /** The menus the player opens: how each is built. Which key opens and shuts which is in menus.ts. */
  private menus = new Menus(this.overlays, {
    pause: () => new PauseOverlay(() => this.quit(), () => this.overlays.push(new OptionsOverlay()), devSeam.cheats && (() => this.overlays.push(devSeam.cheats!(this)))),
    bag: () => new BagOverlay(this.world, this.ask),
    craft: () => new BagOverlay(this.world, this.ask, 'craft'),
    grimoire: () => new GrimoireOverlay(this.world),
    requests: () => new RequestLogOverlay(this.world),
    board: () => new BoardOverlay(this.world, id => this.takes.push(id)),
    store: () => new StoreOverlay(this.world, this.ask),
    bench: () => new BenchOverlay(this.world, this.ask),
    orders: () => new OrdersOverlay(this.world, this.ask),
  }, () => this.sound.menuOpened(this.world));
  /** The screen kick, flashes, recoil and damage numbers (looks only). */
  feel = new HitFeelView();
  /** Trees being cut: which are shaking or falling (looks only). */
  timber = new TimberView();
  /** Monsters that have died, playing their death where they fell (looks only). */
  remains: Remains[] = [];
  /** Plays the sounds and music for what happens. Not part of the World. */
  sound = new SoundDirector();
  /** The last few events, newest last, for the dev overlay and the dev hook. */
  recent: Array<{ step: number; event: GameEvent }> = [];
  /** The layer each frame's ground shadows are gathered on (looks only). */
  private shadows = new ShadowLayer();
  /** The ground of the area he is in, drawn once and kept (looks only). */
  private ground = new GroundCache();
  private showDebug = false;
  /** Draw the dev boxes (devBoxes.ts) without the dev overlay's text: the asset lab's test ground sets it. */
  showBoxes = false;
  /** The player said yes at the bed: the next step's intent asks to sleep. */
  private wantSleep = false;
  /** The same on a defense day, when the bed only offers a rest until dusk. */
  private wantRest = false;
  /** A cutscene's view and the stand-ins it shows, while one runs (overlays/cutscene.ts). Looks only. */
  cut: Cut | null = null;
  /** Requests chosen on the board, waiting to be pressed: one goes into each step's intent (looks to the rules like a key). */
  private takes: string[] = [];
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

  /** The opening card has been shown (it is shown once, before the first step of a new game). */
  private opened = false;

  /**
   * With no World given this is a new game: the story's first morning (newGame). `keep: false` is for a scene that
   * is not the player's game (the asset lab's test ground): it never saves.
   */
  constructor(world: World = newGame((Date.now() & 0x7fffffff) || 1), private opts: { keep?: boolean } = {}) { this.world = world; }
  private save(): void { if (this.opts.keep !== false) saveGame(this.world); }

  update(): void { this.step(readControls({ use: touchActive() && mainButtonUse(this.world) !== null, clear: clearShown(this.world) })); }

  /** One step with the given controls. Returns the World's events (none while an overlay is open). */
  step(controls: Controls): GameEvent[] {
    if (DEV_TOOLS && controls.debug) this.showDebug = !this.showDebug;
    if (controls.mute && !this.overlays.top?.capturing?.()) this.sound.toggleMute();
    const canDefend = unlocked(this.world, DEFENSES_UNLOCK);
    this.storyPages();
    if (this.overlays.open) {
      const before = this.overlays.count;
      // a menu's own key shuts it, and the requests key opens the log over the board (menus.ts); the rest is the menu's
      if (!this.menus.keys(controls, canDefend)) this.overlays.update(controls.ui);
      this.sound.inMenu(this.world, controls.ui, this.overlays.count < before, this.overlays.count > before);
      // a menu that stays open and asked for something (a trade at the store, a brew): the World takes one step
      // to carry it out, and the menu hears what came of it
      if (this.pendingAct && this.overlays.open) {
        const top = this.overlays.top, events = stepWorld(this.world, this.takeAct({ ...IDLE }));
        this.onEvents(events);
        top?.onEvents?.(events);
        return events;
      }
      return [];
    }
    // a menu key opens its menu (menus.ts); the craft key only once there is something to make
    if (this.menus.keys(controls, canDefend)) return [];
    const mx = this.world.mage.x, my = this.world.mage.y;
    const live = liveSteps(this.world);
    const take = this.takes.shift();
    const intent = this.takeAct({ ...controls.intent, ...(take ? { take } : {}), ...(this.wantSleep ? { sleep: true } : {}), ...(this.wantRest ? { rest: true } : {}) });
    this.wantSleep = this.wantRest = false;
    const events = stepWorld(this.world, intent);
    this.shuffling = this.castMove(this.world.mage.x - mx, this.world.mage.y - my);
    this.guarding = this.guardMove(this.world.mage.x - mx, this.world.mage.y - my);
    this.onEvents(events);
    followFx(this.fx, this.world.mage);
    // a hit pause holds the effects too, so an impact's first frame stays up for as long as the world stands still
    const frozen = liveSteps(this.world) === live;
    if (!frozen) { stepFx(this.fx); stepNotes(this.notes); }
    this.feel.step(frozen);
    if (!frozen) stepRemains(this.remains, this.fx);
    if (!frozen) {
      // a tree coming down: its crown lands with a thud that kicks the screen
      this.timber.step(this.world, this.fx);
      for (const crash of this.timber.takeCrashes()) { this.feel.thud(crash.side, 0, 2); this.sound.play('tree-crash'); }
    }
    if (this.fade > 0) this.fade--;
    stepToasts(this.toasts);
    return events;
  }

  /**
   * Stream K: the pages the story puts up by itself. A new game opens on a card over black, and while the story
   * waits for the town's name (the 'name' beat, also after loading a save made just then) the naming screen is up.
   */
  private storyPages(): void {
    const s = this.world.story;
    if (!s.guided || this.overlays.open) return;
    if (!this.opened && s.beat === 'arrive' && this.world.step === 0) this.overlays.push(new StoryCardOverlay(CARDS.opening));
    else if (s.beat === 'name' && this.pendingAct?.kind !== 'name') this.overlays.push(new NameTownOverlay(name => this.ask({ kind: 'name', name })));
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
    fxFromEvents(this.fx, events);
    defenseFx(this.fx, events); // I
    this.feel.onEvents(events, this.fx, this.world.mage.id);
    this.timber.onEvents(events, this.fx); // wood cutting: a tree shakes at a cut, and falls
    remainsFromEvents(this.remains, events);
    this.sound.afterStep(this.world, events);
    notesFromEvents(this.notes, events);
    if (events.some(e => e.type === 'mage-woke')) this.fx.length = 0;
    toastsFromEvents(this.toasts, events);
    // a new area: nothing playing follows him there, and the screen comes up from black
    if (events.some(e => e.type === 'area-changed')) { this.fx.length = 0; this.notes.length = 0; this.fade = FADE_STEPS; }
    for (const e of eventsOf(events, 'talk')) this.overlays.push(new TalkOverlay(this.world, e.villager, e.line, e.request && e.about ? talkTag(e.about, requestTitle(e.request)) : undefined, e.more ? [...e.more] : [])); // C
    for (const e of eventsOf(events, 'story-card')) if (CARDS[e.card]) this.overlays.push(new StoryCardOverlay(CARDS[e.card], 0.72)); // K
    // G: using the board opens it, and whatever a request clears off the map goes in a puff of dust
    if (events.some(e => e.type === 'interact' && e.use === 'board')) this.menus.open('board');
    for (const e of eventsOf(events, 'request-cleared')) spawnFx(this.fx, 'death-puff', e.x, e.y);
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
        this.fx.length = 0; this.notes.length = 0; this.remains.length = 0; this.fade = 0;
        // K: the defense night closes a week: the week's page lies under the night's, so it is read after it
        const week = closesWeek(e.day) && (e.reason === 'defended' || e.reason === 'overrun');
        if (week) this.overlays.push(new WeekSummaryOverlay(this.world, weekOf(e.day), e.reason === 'defended'));
        this.overlays.push(new DaySummaryOverlay(e, this.world, this.lastNight?.day === e.day ? this.lastNight : null, week ? line('screen.week.open') : undefined));
        this.lastNight = null;
      }
      if (e.type === 'day-started') this.save();
      if (e.type === 'rested') { this.fade = FADE_STEPS; this.fx.length = 0; this.notes.length = 0; }
      if (e.type === 'night-omen') this.omen(e.omen, e.night);
    }
  }

  /**
   * A sign of the coming night. The morning's is a page of lines, read after the day's summary. The other two are
   * looks at the east gate: one scout by day, and at dusk the shapes of everything that is about to come in.
   */
  private omen(omen: 'morning' | 'scout' | 'dusk', night: number): void {
    const lines = CARDS[omenCard(omen, night)] ?? [];
    if (!lines.length) return;
    if (omen === 'morning') { this.overlays.pushUnder(new StoryCardOverlay(lines, 0.72)); return; }
    const gate = GATES.east, first = night <= 1;
    const stand = (i: number, row: string, x: number, y: number): Actor =>
      newActor({ id: `cut:${i}`, kind: 'monster', team: 'wild', row, x: gate.x + x, y: gate.y + y, maxHp: 1 });
    const cast: CutActor[] = omen === 'scout'
      ? (first ? [[-84, 2]] : [[-84, 2], [-52, -14], [-40, 16]]).map(([x, y], i) => ({ actor: stand(i, 'bramble-imp', x, y), flees: { x: 2.2, y: 0 } }))
      : [['bramble-imp', -70, 4], ['bramble-imp', -38, -16], ['capling', -22, 14], ...(first ? [] : [['lantern-shade', -100, -10], ['bramble-imp', -128, 14], ['capling', -8, -12]] as const)]
        .map(([row, x, y], i) => ({ actor: stand(i, row as string, x as number, y as number) }));
    const cam = this.camera();
    this.overlays.push(new CutsceneOverlay(this, { x: cam.x + view.w / 2, y: cam.y + H / 2 }, { x: gate.x - 70, y: gate.y }, lines, cast));
  }

  /** The page is being hidden or closed: save, so the day can be picked up where it was left. */
  leave(): void { this.save(); }

  /** The next step's intent asks to sleep: the bed's question was answered yes (or the dev build's cheat chose it). */
  sleepSoon(): void { this.wantSleep = true; }

  /** Save and go back to the title screen (the pause menu's button). */
  private quit(): void {
    this.save();
    setScene(new TitleScene());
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
      }
    }
  }

  /** The top-left corner of the screen in map pixels: centred on the mage, stopped at the map's edges. An area smaller than the screen (the tower's room) is centred, sideways on the screen and up and down in the space above the bars at the bottom, so they do not cover its door. */
  private camera(): { x: number; y: number } {
    const area = areaHere(this.world), m = this.cut ?? this.world.mage;
    const clamp = (v: number, max: number, taken = 0): number => Math.round(max < 0 ? Math.min(0, (max + taken) / 2) : Math.max(0, Math.min(max, v)));
    return { x: clamp(m.x - view.w / 2, areaW(area) - view.w), y: clamp(m.y - H / 2, areaH(area) - H, BOTTOM_BARS) };
  }

  draw(c: Ctx): void {
    const world = this.world;
    this.drawWorld(c, this.camera());
    if (world.mage.area !== HOME_AREA) drawDaylight(c, world.time.minutes);
    else drawRoomLight(c, world, this.camera()); // the tower's room is lit from inside: a milder tint, and the fire's glow
    if (this.fade > 0) {
      c.fillStyle = `rgba(0, 0, 0, ${this.fade / FADE_STEPS})`;
      c.fillRect(0, 0, view.w, H);
    }
    if (!this.overlays.open) drawStoryEdge(c, world, this.camera()); // K: the way to what the story points at
    // a cutscene has the screen to itself
    if (!this.cut) {
      drawHud(c, world);
      drawClock(c, world);
      drawNightHud(c, world); // I
    }
    this.overlays.draw(c);
  }

  /** The props of the area he is in, with the piece of furniture he is floating over the square of floor it would be set down on. */
  private propsHere(): Prop[] {
    const props = areaHere(this.world).props, up = floating(this.world);
    return up ? [...props, up] : props;
  }

  /** The area and everything standing in it, seen from a camera, with no tint and no HUD. The title screen draws the town with this too. */
  drawWorld(c: Ctx, cam: { x: number; y: number }): void {
    const world = this.world, shots = world.spells.shots, kick = this.feel.offset();
    c.save();
    c.translate(-cam.x + kick.x, -cam.y + kick.y);
    this.drawGround(c, cam, view.w, H);
    drawPlots(c, world, world.mage.area); // the garden's soil lies on the ground, under the shadows
    this.drawShadows(c, cam);
    drawDefensesGround(c, world); // I: trap runes and sleeping barriers lie on the ground
    drawPlaceGhost(c, world);     //    and the square a defense in hand would take
    drawWarnings(c, world);
    drawLock(c, world);
    drawRemains(c, this.remains);
    drawFx(c, this.fx, shots, 'behind');
    // things further down the screen draw later, so the mage can walk behind a building and in front of it
    const held = world.tower.held?.prop, lift = floatLift(world);
    const order: Array<Prop | Actor | Placed> = [...this.propsHere(), ...cropProps(world, world.mage.area), ...stateHere(world).actors, world.mage, ...wardsStanding(world), ...(this.cut?.extras ?? [])];
    order.sort((a, b) => a.y - b.y);
    for (const t of order) {
      if ('ward' in t) drawWard(c, world, t);
      else if (t === world.mage) this.feel.actor(c, world.mage, g => drawMage(g, world, this));
      else if ('sprite' in t) {
        this.feel.actor(c, t, g => this.drawProp(g, t, t.id === held ? lift : 0)); drawOnProp(c, world, t);
        if (t.id === ROOM_PROP) drawFloatFloor(c, world); // on the room's floor, under everything standing in it: its grid and the square a floating piece of furniture would take
      }
      else if (t.kind === 'monster') drawMonster(c, world, t, this.feel);
      else if (isDefenseActor(t)) this.feel.actor(c, t, g => drawDefenseActor(g, t));
      else if (t.kind === 'obstacle') this.feel.actor(c, t, g => drawObstacle(g, t));
      else this.feel.actor(c, t, g => drawStandee(g, t));
    }
    drawBench(c, world, this.propsHere().map(p => (p.id === held ? { ...p, y: p.y - lift } : p))); // H: the cauldron bubbling, or the finished potion glinting
    drawSlowed(c, world); // I: frost on what a ward has slowed
    drawFx(c, this.fx, shots, 'front');
    drawSpits(c, world);
    drawNotes(c, this.notes);
    drawRequestMarks(c, world);
    drawStoryMarks(c, world); // K
    if (DEV_TOOLS && (this.showDebug || this.showBoxes)) drawDevBoxes(c, world);
    c.restore();
  }

  drawText(c: Ctx): void {
    this.feel.drawText(c, this.camera());
    if (this.overlays.open) this.overlays.drawText(c);
    else { drawNotesText(c, this.notes, this.camera()); drawHudText(c, this.world); drawToasts(c, this.toasts); drawClockText(c, this.world); drawNightText(c, this.world); drawObjectiveText(c, this.world); drawFloatHints(c, this.world); }
    if (this.showDebug) this.drawDebugText(c);
  }

  /** Dev tools: the whole of the area the mage is in, ground and props, onto a canvas the size of the area. */
  drawAreaMap(c: Ctx): void {
    const area = areaHere(this.world);
    this.drawGround(c, { x: 0, y: 0 }, areaW(area), areaH(area));
    drawPlots(c, this.world, area.id);
    for (const p of [...area.props, ...cropProps(this.world, area.id)].sort((a, b) => a.y - b.y)) { this.drawProp(c, p); drawOnProp(c, this.world, p, area.id); }
  }

  /** The ground under a w by h window whose top-left corner is at `cam`, from the picture kept of the area's ground (groundView.ts). */
  private drawGround(c: Ctx, cam: { x: number; y: number }, w: number, h: number): void {
    this.ground.draw(c, areaHere(this.world), cam, w, h);
    this.ground.waves(c, areaHere(this.world), cam, w, h, this.world.step);
  }

  /**
   * The ground shadows, over the ground and under everything else: each prop and character drawn again, laid over
   * on the ground by the light of the hour (shadows.ts). Characters get an oval under their feet too.
   */
  private drawShadows(c: Ctx, cam: { x: number; y: number }): void {
    const world = this.world, sh = this.shadows;
    sh.begin(cam, lightAt(world.time.minutes, isIndoors(world.mage.area)));
    for (const p of [...this.propsHere(), ...cropProps(world, world.mage.area)]) {
      if (throwsShadow(this.propSprite(p))) sh.cast(p.y, g => this.drawProp(g, p));
    }
    for (const a of stateHere(world).actors) {
      if (a.kind === 'obstacle') { sh.cast(a.y, g => drawObstacleBody(g, a)); continue; }
      sh.oval(a.x, a.y, a.feet.halfW);
      if (a.kind === 'monster') sh.cast(a.y, g => drawMonsterBody(g, world, a, Math.round(a.x), Math.round(a.y)));
      else sh.cast(a.y, g => drawBody(g, a));
    }
    sh.oval(world.mage.x, world.mage.y, world.mage.feet.halfW);
    sh.cast(world.mage.y, g => drawMage(g, world, this));
    sh.finish(c);
  }

  /** A prop standing on the ground: a tree that has been cut, is falling or is a stump is the timber view's to draw; anything else is one picture. */
  private drawProp(c: Ctx, p: Prop, up = 0): void {
    if (!this.timber.draw(c, this.world, this.world.mage.area, p)) sprite(c, this.propSprite(p), p.x - p.foot.x, p.y - p.foot.y - up);
  }

  /** A gathering spot shows its plant, or what is left while it grows back; a crop (gardenView.ts) comes with its own. Anything else has one sprite. */
  private propSprite(p: Prop): string {
    if (p.use === 'bench') return benchSprite(this.world, p);
    if (p.upgrade) return hasUpgrade(this.world, p.upgrade) ? p.sprite : '';
    if (!p.plant) return stagedSprite(this.world, this.world.mage.area, p);
    const row = plantRow(p.plant);
    return ripe(this.world, this.world.mage.area, p) ? row.sprite : row.picked;
  }

  /** Dev overlay (` key): where the game is and the last few events. */
  private drawDebugText(c: Ctx): void {
    const lines = [...describe(this.world).split(' | '), ...this.recent.map(r => `${r.step}: ${formatEvent(r.event)}`.slice(0, 90))];
    lines.forEach((line, i) => label(c, line, 142, 18 + i * 12, { size: 12, outline: true }));
    // what the boxes drawn over the world mean, each line after a square of its colour, down the left side above the key hints
    DEV_BOX_LEGEND.forEach((l, i) => {
      const y = H - 82 - (DEV_BOX_LEGEND.length - i) * 11;
      c.fillStyle = '#000'; c.fillRect(8, y - 7, 8, 8);
      c.fillStyle = l.color; c.fillRect(9, y - 6, 6, 6);
      label(c, l.text, 20, y, { size: 12, outline: true });
    });
  }
}
