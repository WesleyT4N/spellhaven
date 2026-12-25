// The dev hook: `window.spellhaven` in the dev build, so a browser automation script (scripts/drive.mjs) or a
// person at the console can drive the real game step by step and read its state. The player build has none of
// this. Driving the game through the hook goes through the play scene, so effects and overlays behave as in play.
import { audioState, clearAudioLog } from '../engine/audio';
import { view } from '../engine/gfx';
import { endStep } from '../engine/input';
import { areaH, areaW } from '../game/area';
import { STEP_HZ } from '../game/clock';
import { IDLE, type Intent } from '../game/intent';
import { newGame, newWorld, type World } from '../game/world';
import { areaHere } from '../game/here';
import type { GameEvent } from '../game/events';
import { NO_UI, type Controls, type UiInput } from '../scenes/controls';
import { hd } from '../scenes/hdView';
import { PlayScene } from '../scenes/play';
import { clearSave, loadGame } from '../scenes/saving';
import { getScene, setScene } from '../scenes/scene';
import { TitleScene } from '../scenes/title';
import { touchButtons, type TouchButton } from '../scenes/touch';
import { hudClashes, type Clash } from './hudCheck';
import { asciiMap, describe, formatEvent } from './ascii';
import { ReplayScene } from './replayScene';
import { changedByHand, copyLast, watchCode } from './replays';
import { parseScript, runOps } from './script';
import { elementById } from '../guards';
import { must } from '../must';

/**
 * `manual`: while true, main.ts stops stepping the game on its own: only the hook's step() and run() advance it.
 * `speed`: how many steps main.ts takes for each one the clock owes (the Cheats menu's fast-forward, devMenus.ts).
 * `stageRows`: the most rows of pixels the HD stage is drawn at (the Cheats menu's stage size), for trying a lighter stage on a phone.
 * `timing`: main.ts shows frames a second and the time a frame takes at the top of the screen (the Cheats menu's frame timer).
 * `redraw`: while the clock is stopped main.ts draws only when this is set, and clears it. A call to the hook that can
 *   change what is on screen sets it (see `watched`), so a script that only reads the World costs no frames.
 */
export const dev = { manual: false, speed: 1, timing: false, stageRows: 1600, redraw: true };

/**
 * The hook as scripts see it: reaching for any of its members but the plain reads named here asks for a redraw.
 * Drawing the stage is by far the slowest thing the page does (a third of a second a frame on a machine with no
 * graphics card), and every call a test makes waits for the frame in progress, so a stopped game that redrew every
 * frame made each call that slow. A test that writes into the World directly and then wants a picture goes through
 * the driver's `shot`, which asks for one itself.
 */
export function watched<T extends object>(hook: T, reads: ReadonlyArray<keyof T>): T {
  const quiet = new Set<PropertyKey>(reads);
  return new Proxy(hook, { get(target, key, receiver): unknown { if (!quiet.has(key)) dev.redraw = true; return Reflect.get(target, key, receiver); } });
}

function play(): PlayScene {
  const s = getScene();
  if (!(s instanceof PlayScene)) throw new Error('the play scene is not the active scene');
  return s;
}

/** `window.spellhaven`: what a script or the browser tests can ask of the game. */
/** The finger holdFinger left down: how to send it an event, and where it is. */
let held: { send: (type: string, at: { x: number; y: number }) => void; at: { x: number; y: number } } | null = null;

function makeHook() {
  const controls = (c: Partial<Controls>): Controls => ({ intent: { ...IDLE }, ui: NO_UI, pause: false, bag: false, debug: false, ...c });
  const stepOnce = (intent: Intent): GameEvent[] => play().step(controls({ intent }));
  return {
    /** The live World (plain data: JSON.stringify it to copy it out). */
    get world(): World { return play().world; },
    /** Draw the next frame. With the clock stopped the game draws only after a call that may change the screen; this is one. */
    redraw(): void { dev.redraw = true; },
    /** Stop (true) or resume (false) the game's own clock. */
    manual(on = true): void { dev.manual = on; },
    /** Show (true) or hide the frame timer, as the Cheats menu's row does. */
    timing(on = true): void { dev.timing = on; },
    /** Draw the HD stage at no more than this many rows of pixels (1600 is the usual limit). */
    stage(rows = 1600): void { dev.stageRows = rows; },
    /** What the HD stage asked of the graphics card (Three.js's counts) and the bytes of pictures it has sent so far. */
    stageInfo(): { calls: number; triangles: number; textures: number; geometries: number; sent: number } | null { return hd.stage?.info ?? null; },
    /** Start a fresh game with a seed, with the clock stopped. */
    reset(seed = 1): string {
      dev.manual = true;
      clearAudioLog();
      setScene(new PlayScene(newWorld(seed)));
      return describe(play().world);
    },
    /** Start a new game as the title screen does (the story's arrival), with the clock stopped. */
    newGame(seed = 1): string {
      dev.manual = true;
      clearAudioLog();
      setScene(new PlayScene(newGame(seed)));
      return describe(play().world);
    },
    /** Advance n steps with one intent held. Returns the events. */
    step(n = 1, intent: Partial<Intent> = {}): GameEvent[] {
      dev.manual = true;
      const events: GameEvent[] = [];
      for (let i = 0; i < n; i++) events.push(...stepOnce({ ...IDLE, ...intent }));
      return events;
    },
    /** Run a script (see dev/script.ts). Returns the events as lines of text. */
    run(script: string): string[] {
      dev.manual = true;
      return runOps(parseScript(script), () => { changedByHand(play()); return play().world; }, stepOnce).map(formatEvent);
    },
    /** One step with the pause key pressed (opens the pause menu, or closes the top overlay). */
    pause(): void { dev.manual = true; play().step(controls({ ui: { ...NO_UI, cancel: true }, pause: true })); },
    /** One step with the bag key pressed (opens the bag screen, or closes it). */
    bag(): void { dev.manual = true; play().step(controls({ bag: true })); },
    /** One step with the quest log key pressed (opens the quest log, or closes it). */
    requests(): void { dev.manual = true; play().step(controls({ requests: true })); },
    craft(): void { dev.manual = true; play().step(controls({ craft: true })); },
    /** One step of menu input for the top overlay: spellhaven.ui({ confirm: true }) or ({ tap: { x, y } }). */
    ui(input: Partial<UiInput>): void {
      dev.manual = true;
      const s = getScene(), ui = { ...NO_UI, ...input };
      if (s instanceof TitleScene || s instanceof ReplayScene) s.step(ui);
      else play().step(controls({ ui }));
    },
    /** Which scene is showing. */
    scene: (): 'title' | 'play' | 'replay' => { const s = getScene(); return s instanceof TitleScene ? 'title' : s instanceof ReplayScene ? 'replay' : 'play'; },
    /** The last minutes of the game as a code (dev/replays.ts), and whether it replays to the World the game is in now. */
    lastMinutes: () => copyLast(play()),
    /** Open a recording's code to be watched, held `seconds` in, with the clock stopped: `ui` works its bar and `film` plays it on. False if this build cannot read it. */
    async watch(code: string, seconds = 0): Promise<boolean> {
      dev.manual = true;
      if (!await watchCode(code, getScene() instanceof PlayScene ? play() : new PlayScene(newWorld(1), { keep: false }))) return false;
      const s = getScene();
      if (s instanceof ReplayScene) s.seek(Math.round(seconds * STEP_HZ));
      return true;
    },
    /** Play the film being watched on by n steps. Says where it stands: steps shown, of how many, and the World then. */
    film(n = 0): { at: number; of: number; playing: boolean; world: World } {
      const s = getScene();
      if (!(s instanceof ReplayScene)) throw new Error('no recording is being watched');
      for (let i = 0; i < n; i++) s.step(NO_UI);
      return { at: s.at, of: s.length, playing: s.playing, world: s.play.world };
    },
    /** Go to the title screen without saving, with the clock stopped. */
    title(): void { dev.manual = true; setScene(new TitleScene()); },
    /** What the page being hidden or closed does (the play scene saves). */
    leave(): void { getScene()?.leave?.(); },
    /** The saved World as the game would load it, or null. */
    saved: (): World | null => loadGame(),
    clearSave: (): void => clearSave(),
    /** One step with the grimoire key pressed (opens the grimoire, or shuts it). */
    grimoire(): void { dev.manual = true; play().step(controls({ grimoire: true })); },
    /** Advance n steps through the real input path (keys and touches read as in play), with the clock stopped. */
    live(n = 1): void {
      dev.manual = true;
      for (let i = 0; i < n; i++) { play().update(); endStep(); }
    },
    /**
     * A real finger: touch the canvas at a point (game pixels), keep it down for `steps` steps of real input,
     * and lift it. With `to`, the finger slides there first, which is how the walk stick is pushed.
     */
    finger(at: { x: number; y: number }, steps = 1, to?: { x: number; y: number }): void {
      const canvas = elementById('game', HTMLCanvasElement), r = canvas.getBoundingClientRect();
      const send = (type: string, p: { x: number; y: number }): void => {
        canvas.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 31, bubbles: true,
          clientX: r.left + p.x * r.width / view.w, clientY: r.top + p.y * r.height / view.h }));
      };
      send('pointerdown', at);
      if (to) send('pointermove', to);
      this.live(steps);
      send('pointerup', to ?? at);
      this.live(1);
    },
    /**
     * A real finger put down at a point (game pixels) and, with `to`, slid there, then left down for two steps of
     * real input, so a screenshot shows what a held finger shows. liftFinger takes it up.
     */
    holdFinger(at: { x: number; y: number }, to?: { x: number; y: number }): void {
      const canvas = elementById('game', HTMLCanvasElement), r = canvas.getBoundingClientRect();
      const p = to ?? at;
      const send = (type: string, q: { x: number; y: number }): void => {
        canvas.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 32, bubbles: true,
          clientX: r.left + q.x * r.width / view.w, clientY: r.top + q.y * r.height / view.h }));
      };
      send('pointerdown', at);
      if (to) send('pointermove', to);
      held = { send, at: p };
      this.live(2);
    },
    /** Lift the finger holdFinger put down. */
    liftFinger(): void {
      if (!held) return;
      held.send('pointerup', held.at);
      held = null;
      this.live(1);
    },
    /** The touch buttons and where they are on this screen. */
    touchButtons: (): TouchButton[] => touchButtons(),
    /** Where a point `h` pixels above a spot of the map is on the screen, in game pixels, as the last frame was drawn. */
    spot: (x: number, y: number, h = 0): { x: number; y: number } => play().stage.view.spot(x, y, h),
    /** The size of the screen in game pixels. */
    screen: (): { w: number; h: number } => ({ ...view }),
    /** Every two parts of the HUD drawn over each other as the game stands, with these messages showing too, and what runs off the screen (hudCheck.ts). */
    hudClashes(messages: string[] = []): Clash[] {
      const p = play(), was = [...p.toasts];
      p.toasts.push(...messages.map(text => ({ text, t: 0 })));
      try { return hudClashes(c => { p.drawHudPictures(c); p.drawHudWords(c); }); } finally { p.toasts.splice(0, p.toasts.length, ...was); }
    },
    /** The lines of text at the top of the screen (a fizzle, a new spell). */
    toasts: (): string[] => play().toasts.map(n => n.text),
    /** Show or hide the dev overlay (the ` key). */
    debug(): void { play().step(controls({ debug: true })); },
    describe: (): string => describe(play().world),
    map: (): string => asciiMap(play().world),
    /** A picture of the whole area the mage is in (ground and props), as a PNG data URL. */
    areaShot(): string {
      const area = areaHere(play().world), canvas = document.createElement('canvas');
      canvas.width = areaW(area); canvas.height = areaH(area);
      play().stage.drawMap(must(canvas.getContext('2d'), 'a 2D canvas'), play().world);
      return canvas.toDataURL('image/png');
    },
    /** How many overlays are open. */
    overlays: (): number => play().overlays.count,
    /** How many pickup notes are showing. */
    notes: (): number => play().looks.notes.length,
    /** How many effects are playing: sheets, and toon particles. */
    fx: (): number => play().looks.fx.length + play().looks.particles.parts.list.length,
    /** How far the picture is shifted right now by a blow's kick or shudder, in map pixels. */
    kick: (): { x: number; y: number } => play().looks.feel.offset(),
    /** Where sound stands: whether audio is running, the music, and the last sounds asked for (engine/audio.ts). */
    audio: audioState,
    /** One step with the mute key pressed. */
    mute(): void { play().step({ intent: { ...IDLE }, ui: NO_UI, pause: false, bag: false, debug: false, mute: true }); },
  };
}
export type DevHook = ReturnType<typeof makeHook>;

export function installDevHook(): void {
  // a redraw is asked for by every member but these, which only read
  const reads = ['world', 'touchButtons', 'screen', 'spot', 'hudClashes', 'toasts', 'describe', 'map', 'areaShot', 'overlays', 'notes', 'fx', 'kick', 'audio'] as const;
  Object.assign(window, { spellhaven: watched(makeHook(), reads) });
}
