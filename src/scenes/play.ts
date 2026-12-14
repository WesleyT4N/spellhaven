// The play scene: the area the mage is in, drawn with a camera that follows him, under the HUD and any open
// overlays. It owns the World and is the only thing that steps it. Each step it reads the controls, steps the
// World (unless an overlay is open), and turns the events that come back into effects and sounds.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, spriteCentred, view, H, TILE, type Ctx } from '../engine/gfx';
import { describe, formatEvent } from '../dev/ascii';
import { DEV_TOOLS } from '../flags';
import { vecOf, type Actor, type Dir } from '../game/actors';
import { areaH, areaW, type Prop } from '../game/area';
import { decalAt, groundLayers, stonesAt } from '../game/ground';
import { heldItem, ripe } from '../game/bag';
import { IDLE, type Act, type Intent } from '../game/intent';
import { storeOpen } from '../game/store';
import { STEP_HZ } from '../game/clock';
import { itemRow, STAFF } from '../game/data/items';
import { MONSTERS } from '../game/data/monsters';
import { plantRow } from '../game/data/plants';
import { spellRow } from '../game/data/spells';
import { VILLAGERS } from '../game/data/villagers';
import { eventsOf, type GameEvent } from '../game/events';
import { followFx, spawnFx, stepFx, type Fx } from '../game/fx';
import { DEFENSES_UNLOCK, isDefenseActor, nightAhead, type Placed } from '../game/defense';
import { HIT_FEEL, isDown, liveSteps } from '../game/hitFeel';
import { unlocked } from '../game/progress';
import { CARDS } from '../game/data/story';
import { line } from '../game/script';
import { BED_USE, HOME_AREA, isDefenseDay, weekOf } from '../game/time';
import { areaHere, newGame, stateHere, stepWorld, type World } from '../game/world';
import { readControls, type Controls } from './controls';
import { drawClock, drawClockText, drawDaylight } from './day';
import { defenseFx, drawDefenseActor, drawPlaceGhost, drawDefensesGround, drawNightHud, drawNightText, drawSlowed, drawWard, wardsStanding } from './defenseView';
import { HitFeelView } from './hitFeelView';
import { drawHud, drawHudText } from './hud';
import { DEV_BOX_LEGEND, drawDevBoxes } from './devBoxes';
import { drawLock, drawMonster, drawMonsterBody, drawRemains, drawSpits, drawWarnings, remainsFromEvents, stepRemains, type Remains } from './monsterView';
import { drawNotes, drawNotesText, notesFromEvents, stepNotes, type Note } from './notes';
import { BagOverlay } from './overlays/bag';
import { BenchOverlay } from './overlays/bench';
import { StoreOverlay } from './overlays/store';
import { benchSprite, drawBench } from './towerView';
import { GrimoireOverlay } from './overlays/grimoire';
import { drawToasts, stepToasts, toastsFromEvents, type Toast } from './toasts';
import { OverlayStack } from './overlays/overlay';
import { DaySummaryOverlay } from './overlays/daySummary';
import { OptionsOverlay } from './overlays/options';
import { PauseOverlay } from './overlays/pause';
import { SleepOverlay } from './overlays/sleep';
import { StoryCardOverlay } from './overlays/card';
import { NameTownOverlay } from './overlays/nameTown';
import { WeekSummaryOverlay } from './overlays/weekSummary';
import { drawObjectiveText, drawStoryEdge, drawStoryMarks } from './storyView';
import { saveGame } from './saving';
import { setScene, type Scene } from './scene';
import { TitleScene } from './title';
import { BoardOverlay, RequestLogOverlay } from './overlays/requests';
import { TalkOverlay } from './overlays/talk';
import { drawObstacle, drawObstacleBody, drawRequestMarks, requestTitle, stagedSprite } from './requestView';
import { isIndoors, lightAt, ShadowLayer, throwsShadow } from './shadows';
import { SoundDirector } from './sound';
import { kitColor, kitSprite, label } from './ui';
import { drawFx, fxFromEvents } from './worldFx';

/** assets/characters/mage/mage.json */
interface MageSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { sheet: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: Clip; dodge: Clip; knockout: Clip;
  /** With something other than the staff in hand: no staff, hands up, and the item drawn over his head. */
  carryIdle: { sheet: string; cell: number; columns: Dir[] }; carryWalk: Clip; carryAt: { y: number };
  /** Eating or drinking. */
  consume: Clip;
  /** One clip per casting action: the throw for a shot, the raised staff for a spray or an aura, and the shuffle. */
  cast: Clip; channel: Clip; castWalk: Clip; castStrafe: Clip; guardStep: Clip;
}
interface Clip { sheet: string; frames: number; fps: number; /** Play once and stay on the last frame. */ hold?: boolean }

/** assets/villagers/villagers.json: the layout every villager's folder shares. */
interface VillagerSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { file: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: { file: string; frames: number; fps: number };
}

/** The words before a request's title in the talk box, by what the villager is saying about it. */
const TALK_TAG = { ask: 'New request', remind: 'Request', thanks: 'Request done', sorry: 'Request spoiled' } as const;
/** Monsters are one 48px frame each for now, with their feet at this point. */
const STANDEE_FOOT = { x: 24, y: 43 };
/** How many steps the screen takes to come up from black after walking into another area. */
const FADE_STEPS = 24;
const SPRITES: Record<string, string> = Object.fromEntries(MONSTERS.map(r => [r.id, r.sprite]));
const VILLAGER_ART: Record<string, string> = Object.fromEntries(VILLAGERS.map(r => [r.id, r.sprite]));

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
  /** The screen kick, flashes, recoil and damage numbers (looks only). */
  feel = new HitFeelView();
  /** Monsters that have died, playing their death where they fell (looks only). */
  remains: Remains[] = [];
  /** Plays the sounds and music for what happens. Not part of the World. */
  sound = new SoundDirector();
  /** The last few events, newest last, for the dev overlay and the dev hook. */
  recent: Array<{ step: number; event: GameEvent }> = [];
  private sheet = assetData<MageSheet>('characters/mage/mage.json');
  private villagerSheet = assetData<VillagerSheet>('villagers/villagers.json');
  /** The layer each frame's ground shadows are gathered on (looks only). */
  private shadows = new ShadowLayer();
  private showDebug = false;
  /** Draw the dev boxes (devBoxes.ts) without the dev overlay's text: the asset lab's test ground sets it. */
  showBoxes = false;
  /** The player said yes at the bed: the next step's intent asks to sleep. */
  private wantSleep = false;
  /** Requests chosen on the board, waiting to be pressed: one goes into each step's intent (looks to the rules like a key). */
  private takes: string[] = [];
  /** How the mage moved during this step of a cast: the way he faces (cast-walk clip), any other way (the sidestep clip) or not at all. */
  private shuffling: 'forward' | 'strafe' | null = null;
  /** He moved this step while locked onto a foe, and not toward it: the guard-step clip plays in place of the walk. */
  private guarding = false;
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

  update(): void { this.step(readControls()); }

  /** One step with the given controls. Returns the World's events (none while an overlay is open). */
  step(controls: Controls): GameEvent[] {
    if (DEV_TOOLS && controls.debug) this.showDebug = !this.showDebug;
    if (controls.mute && !this.overlays.top?.capturing?.()) this.sound.toggleMute();
    const canDefend = unlocked(this.world, DEFENSES_UNLOCK);
    this.storyPages();
    if (this.overlays.open) {
      const before = this.overlays.count;
      // the bag key closes the bag screen it opened
      if (controls.bag && this.overlays.top instanceof BagOverlay) this.overlays.pop();
      // and the grimoire key the grimoire
      else if (controls.grimoire && this.overlays.top instanceof GrimoireOverlay) this.overlays.pop();
      // and the requests key the request log; from the board it opens the log on top
      else if (controls.requests && this.overlays.top instanceof RequestLogOverlay) this.overlays.pop();
      else if (controls.requests && this.overlays.top instanceof BoardOverlay) this.overlays.push(new RequestLogOverlay(this.world));
      else this.overlays.update(controls.ui);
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
    if (controls.pause) { this.overlays.push(new PauseOverlay(() => this.quit(), () => this.overlays.push(new OptionsOverlay()))); this.sound.menuOpened(this.world); return []; }
    if (controls.bag) { this.overlays.push(new BagOverlay(this.world, this.ask)); this.sound.menuOpened(this.world); return []; }
    if (controls.grimoire) { this.overlays.push(new GrimoireOverlay(this.world)); this.sound.menuOpened(this.world); return []; }
    if (controls.requests) { this.overlays.push(new RequestLogOverlay(this.world)); this.sound.menuOpened(this.world); return []; }
    // the craft key opens the bag on its Craft tab, once there is something to make
    if (controls.craft && canDefend) { this.overlays.push(new BagOverlay(this.world, this.ask, 'craft')); this.sound.menuOpened(this.world); return []; }
    const mx = this.world.mage.x, my = this.world.mage.y;
    const live = liveSteps(this.world);
    const take = this.takes.shift();
    const intent = this.takeAct({ ...controls.intent, ...(take ? { take } : {}), ...(this.wantSleep ? { sleep: true } : {}) });
    this.wantSleep = false;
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

  /** Which way a move of (dx, dy) during a cast goes, against the way he faces (his facing is locked while he casts). */
  /** Locked onto a foe and walking any way but toward it: he sidesteps or backs off still facing it (the guard-step clip). */
  private guardMove(dx: number, dy: number): boolean {
    const m = this.world.mage;
    if (m.state !== 'walk' || m.lock === null || (!dx && !dy)) return false;
    const v = vecOf(m.dir);
    return (dx * v.x + dy * v.y) / (Math.hypot(dx, dy) * Math.hypot(v.x, v.y)) <= 0.64;
  }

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
    remainsFromEvents(this.remains, events);
    this.sound.afterStep(this.world, events);
    notesFromEvents(this.notes, events);
    if (events.some(e => e.type === 'mage-woke')) this.fx.length = 0;
    toastsFromEvents(this.toasts, events);
    // a new area: nothing playing follows him there, and the screen comes up from black
    if (events.some(e => e.type === 'area-changed')) { this.fx.length = 0; this.notes.length = 0; this.fade = FADE_STEPS; }
    for (const e of eventsOf(events, 'talk')) this.overlays.push(new TalkOverlay(this.world, e.villager, e.line, e.request && e.about ? `${TALK_TAG[e.about]}: ${requestTitle(e.request)}` : undefined, e.more ? [...e.more] : [])); // C
    for (const e of eventsOf(events, 'story-card')) if (CARDS[e.card]) this.overlays.push(new StoryCardOverlay(CARDS[e.card], 0.72)); // K
    // G: using the board opens it, and whatever a request clears off the map goes in a puff of dust
    if (events.some(e => e.type === 'interact' && e.use === 'board')) { this.overlays.push(new BoardOverlay(this.world, id => this.takes.push(id))); this.sound.menuOpened(this.world); }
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
        if (nightAhead(this.world)) this.toasts.push({ text: 'No sleeping tonight: the monsters come at dusk.', t: 0 });
        else this.overlays.push(new SleepOverlay(this.world.time.minutes, () => { this.wantSleep = true; }));
      }
      if (e.type === 'night-ended') this.lastNight = e;
      if (e.type === 'day-ended') {
        this.fx.length = 0; this.notes.length = 0; this.remains.length = 0; this.fade = 0;
        // K: the defense night closes a week: the week's page lies under the night's, so it is read after it
        const week = isDefenseDay(e.day) && (e.reason === 'defended' || e.reason === 'overrun');
        if (week) this.overlays.push(new WeekSummaryOverlay(this.world, weekOf(e.day), e.reason === 'defended'));
        this.overlays.push(new DaySummaryOverlay(e, this.world, this.lastNight?.day === e.day ? this.lastNight : null, week ? line('screen.week.open') : undefined));
        this.lastNight = null;
      }
      if (e.type === 'day-started') this.save();
    }
  }

  /** The page is being hidden or closed: save, so the day can be picked up where it was left. */
  leave(): void { this.save(); }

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
        if (storeOpen(this.world)) { this.overlays.push(new StoreOverlay(this.world, this.ask)); this.sound.menuOpened(this.world); }
        else this.toasts.push({ text: 'The store is shut for the night.', t: 0 });
      } else if (e.use === 'bench' && !events.some(x => x.type === 'brew-collected')) {
        this.overlays.push(new BenchOverlay(this.world, this.ask));
        this.sound.menuOpened(this.world);
      }
    }
  }

  /** The top-left corner of the screen in map pixels: centred on the mage, stopped at the map's edges. An area smaller than the screen (the tower's room) is centred. */
  private camera(): { x: number; y: number } {
    const area = areaHere(this.world), m = this.world.mage;
    const clamp = (v: number, max: number): number => Math.round(max < 0 ? max / 2 : Math.max(0, Math.min(max, v)));
    return { x: clamp(m.x - view.w / 2, areaW(area) - view.w), y: clamp(m.y - H / 2, areaH(area) - H) };
  }

  draw(c: Ctx): void {
    const world = this.world;
    this.drawWorld(c, this.camera());
    if (world.mage.area !== HOME_AREA) drawDaylight(c, world.time.minutes); // the tower's room is lit from inside
    if (this.fade > 0) {
      c.fillStyle = `rgba(0, 0, 0, ${this.fade / FADE_STEPS})`;
      c.fillRect(0, 0, view.w, H);
    }
    if (!this.overlays.open) drawStoryEdge(c, world, this.camera()); // K: the way to what the story points at
    drawHud(c, world);
    drawClock(c, world);
    drawNightHud(c, world); // I
    this.overlays.draw(c);
  }

  /** The area and everything standing in it, seen from a camera, with no tint and no HUD. The title screen draws the town with this too. */
  drawWorld(c: Ctx, cam: { x: number; y: number }): void {
    const world = this.world, shots = world.spells.shots, kick = this.feel.offset();
    c.save();
    c.translate(-cam.x + kick.x, -cam.y + kick.y);
    this.drawGround(c, cam, view.w, H);
    this.drawShadows(c, cam);
    drawDefensesGround(c, world); // I: trap runes and sleeping barriers lie on the ground
    drawPlaceGhost(c, world);     //    and the square a defense in hand would take
    drawWarnings(c, world);
    drawLock(c, world);
    drawRemains(c, this.remains);
    drawFx(c, this.fx, shots, 'behind');
    // things further down the screen draw later, so the mage can walk behind a building and in front of it
    const order: Array<Prop | Actor | Placed> = [...areaHere(world).props, ...stateHere(world).actors, world.mage, ...wardsStanding(world)];
    order.sort((a, b) => a.y - b.y);
    for (const t of order) {
      if ('ward' in t) drawWard(c, world, t);
      else if (t === world.mage) this.feel.actor(c, world.mage, g => this.drawMage(g));
      else if ('sprite' in t) sprite(c, this.propSprite(t), t.x - t.foot.x, t.y - t.foot.y);
      else if (t.kind === 'monster') drawMonster(c, world, t, this.feel);
      else if (isDefenseActor(t)) this.feel.actor(c, t, g => drawDefenseActor(g, t));
      else if (t.kind === 'obstacle') this.feel.actor(c, t, g => drawObstacle(g, t));
      else this.feel.actor(c, t, g => this.drawStandee(g, t));
    }
    drawBench(c, world); // H: the cauldron bubbling, or the finished potion glinting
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
    else { drawNotesText(c, this.notes, this.camera()); drawHudText(c, this.world); drawToasts(c, this.toasts); drawClockText(c, this.world); drawNightText(c, this.world); drawObjectiveText(c, this.world); }
    if (this.showDebug) this.drawDebugText(c);
  }

  /** Dev tools: the whole of the area the mage is in, ground and props, onto a canvas the size of the area. */
  drawAreaMap(c: Ctx): void {
    const area = areaHere(this.world);
    this.drawGround(c, { x: 0, y: 0 }, areaW(area), areaH(area));
    for (const p of [...area.props].sort((a, b) => a.y - b.y)) sprite(c, this.propSprite(p), p.x - p.foot.x, p.y - p.foot.y);
  }

  /** The ground under a w by h window whose top-left corner is at `cam`: each tile's layers, then the details. */
  private drawGround(c: Ctx, cam: { x: number; y: number }, w: number, h: number): void {
    const area = areaHere(this.world);
    const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(area.cols - 1, Math.floor((cam.x + w) / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(area.rows - 1, Math.floor((cam.y + h) / TILE));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      for (const l of groundLayers(area, tx, ty)) cell(c, l.sheet, l.sx, l.sy, TILE, TILE, tx * TILE, ty * TILE);
    }
    // which paving stones are cream, a tile further out because a stone may reach into the tile before it
    for (let ty = y0; ty <= Math.min(area.rows - 1, y1 + 1); ty++) for (let tx = x0; tx <= Math.min(area.cols - 1, x1 + 1); tx++) {
      for (const s of stonesAt(area, tx, ty)) cell(c, s.sheet, s.sx, 0, s.w, s.h, s.x, s.y);
    }
    // the small details go on afterwards, because one may reach over the edge of its tile (so look a tile further out)
    for (let ty = Math.max(0, y0 - 1); ty <= Math.min(area.rows - 1, y1 + 1); ty++) for (let tx = Math.max(0, x0 - 1); tx <= Math.min(area.cols - 1, x1 + 1); tx++) {
      const d = decalAt(area, tx, ty);
      if (d) spriteCentred(c, d.sprite, d.x, d.y);
    }
  }

  /**
   * The ground shadows, over the ground and under everything else: each prop and character drawn again, laid over
   * on the ground by the light of the hour (shadows.ts). Characters get an oval under their feet too.
   */
  private drawShadows(c: Ctx, cam: { x: number; y: number }): void {
    const world = this.world, sh = this.shadows;
    sh.begin(cam, lightAt(world.time.minutes, isIndoors(world.mage.area)));
    for (const p of areaHere(world).props) {
      const art = this.propSprite(p);
      if (throwsShadow(art)) sh.cast(p.y, g => sprite(g, art, p.x - p.foot.x, p.y - p.foot.y));
    }
    for (const a of stateHere(world).actors) {
      if (a.kind === 'obstacle') { sh.cast(a.y, g => drawObstacleBody(g, a)); continue; }
      sh.oval(a.x, a.y, a.feet.halfW);
      if (a.kind === 'monster') sh.cast(a.y, g => drawMonsterBody(g, world, a, Math.round(a.x), Math.round(a.y)));
      else sh.cast(a.y, g => this.drawBody(g, a));
    }
    sh.oval(world.mage.x, world.mage.y, world.mage.feet.halfW);
    sh.cast(world.mage.y, g => this.drawMage(g));
    sh.finish(c);
  }

  /** A gathering spot shows its plant, or what is left while it grows back. Anything else has one sprite. */
  private propSprite(p: Prop): string {
    if (p.use === 'bench') return benchSprite(this.world);
    if (!p.plant) return stagedSprite(this.world, this.world.mage.area, p);
    const row = plantRow(p.plant);
    return ripe(this.world, this.world.mage.area, p) ? row.sprite : row.picked;
  }

  private drawMage(c: Ctx): void {
    const s = this.sheet, m = this.world.mage;
    if (!s) return;
    const x = m.x - s.foot.x, y = m.y - s.foot.y;
    if (isDown(this.world)) {
      // knocked out: he falls the way he was facing, once, and lies there until he wakes
      const clip = s.knockout, fallen = (this.world.monsters.feel.downFor ?? HIT_FEEL.down) - this.world.monsters.feel.down;
      cell(c, clip.sheet, Math.min(clip.frames - 1, Math.floor(fallen * clip.fps / STEP_HZ)) * s.cell, s.rows.indexOf(m.dir) * s.cell, s.cell, s.cell, x, y);
      return;
    }
    // with an item in hand instead of the staff he holds it up over his head, standing and walking
    const held = heldItem(this.world), carried = held && held !== STAFF ? itemRow(held) : undefined;
    if (m.state === 'idle') {
      const idle = carried ? s.carryIdle : s.idle, pad = (s.cell - idle.cell) / 2;
      cell(c, idle.sheet, idle.columns.indexOf(m.dir) * idle.cell, 0, idle.cell, idle.cell, x + pad, y + pad);
      if (carried) this.drawCarried(c, carried.icon, 0);
      return;
    }
    // each action has its own clip: walking, carrying, sidestepping round a locked target, the dodge step, walking or sidestepping through a cast, throwing a shot, raising the staff
    const clip = m.state === 'walk' ? (carried ? s.carryWalk : this.guarding ? s.guardStep : s.walk) : m.state === 'dodge' ? s.dodge : m.state === 'use' ? s.consume
      : this.shuffling === 'forward' ? s.castWalk : this.shuffling === 'strafe' ? s.castStrafe
      : m.casting && spellRow(m.casting).shape.kind === 'shot' ? s.cast : s.channel;
    // walking and the casts loop; the dodge and the channel play once and hold their last frame
    const at = Math.floor(m.t * clip.fps / STEP_HZ);
    const frame = m.state === 'dodge' || m.state === 'use' || clip.hold ? Math.min(at, clip.frames - 1) : at % clip.frames;
    const row = s.rows.indexOf(m.dir) * s.cell;
    if (m.state === 'dodge') {
      // a trail: two fading copies of him where he was a few steps ago
      for (const [back, alpha] of [[5, 0.2], [2.5, 0.4]]) {
        c.globalAlpha = alpha;
        cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x - m.vx * back, y - m.vy * back);
      }
      c.globalAlpha = 1;
    }
    cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x, y);
    // the item bobs a pixel with his steps
    if (carried && m.state === 'walk') this.drawCarried(c, carried.icon, frame % 3 === 1 ? -1 : 0);
  }

  /** The item in his hands, over his head: its icon at the size the hotbar shows it, resting on the tip of his hat. */
  private drawCarried(c: Ctx, icon: string, bob: number): void {
    const img = assetImage(kitSprite(icon)), m = this.world.mage;
    if (img && this.sheet) c.drawImage(img, Math.round(m.x - img.width), Math.round(m.y - this.sheet.carryAt.y - img.height * 2) + bob, img.width * 2, img.height * 2);
  }

  /** A villager: the frame for their facing while they stand, their walk clip while they walk. */
  private drawVillager(c: Ctx, a: Actor, s: VillagerSheet): void {
    const folder = VILLAGER_ART[a.row], x = a.x - s.foot.x, y = a.y - s.foot.y;
    if (a.state === 'walk') {
      const frame = Math.floor(a.t * s.walk.fps / STEP_HZ) % s.walk.frames;
      cell(c, `${folder}/${s.walk.file}`, frame * s.cell, s.rows.indexOf(a.dir) * s.cell, s.cell, s.cell, x, y);
    } else {
      const pad = (s.cell - s.idle.cell) / 2;
      cell(c, `${folder}/${s.idle.file}`, s.idle.columns.indexOf(a.dir) * s.idle.cell, 0, s.idle.cell, s.idle.cell, x + pad, y + pad);
    }
  }

  /** A villager's (or a sheetless monster's) sprite alone: what throws its shadow. */
  private drawBody(c: Ctx, a: Actor): void {
    if (a.kind === 'villager' && this.villagerSheet) this.drawVillager(c, a, this.villagerSheet);
    else sprite(c, SPRITES[a.row] ?? '', a.x - STANDEE_FOOT.x, a.y - STANDEE_FOOT.y);
  }

  /** A villager or monster, with a small health bar over it once it is hurt. Monsters are one frame each. */
  private drawStandee(c: Ctx, a: Actor): void {
    this.drawBody(c, a);
    if (a.hp >= a.maxHp) return;
    const x = Math.round(a.x) - 12, y = Math.round(a.y) - STANDEE_FOOT.y - 4;
    c.fillStyle = kitColor('ink');
    c.fillRect(x - 1, y - 1, 26, 5);
    c.fillStyle = kitColor('hp', '#c00');
    c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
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
