// The dev hook: `window.runestead` in the dev build, so a browser automation script (scripts/drive.mjs) or a
// person at the console can drive the real game step by step and read its state. The player build has none of
// this. Driving the game through the hook goes through the play scene, so effects and overlays behave as in play.
import { audioState, clearAudioLog } from '../engine/audio';
import { IDLE, type Intent } from '../game/intent';
import { newWorld, type World } from '../game/world';
import type { GameEvent } from '../game/events';
import { NO_UI, type Controls, type UiInput } from '../scenes/controls';
import { PlayScene } from '../scenes/play';
import { getScene, setScene } from '../scenes/scene';
import { asciiMap, describe, formatEvent } from './ascii';
import { parseScript, runOps } from './script';

/** While true, main.ts stops stepping the game on its own: only the hook's step() and run() advance it. */
export const dev = { manual: false };

function play(): PlayScene {
  const s = getScene();
  if (!(s instanceof PlayScene)) throw new Error('the play scene is not the active scene');
  return s;
}

export function installDevHook(): void {
  const controls = (c: Partial<Controls>): Controls => ({ intent: { ...IDLE }, ui: NO_UI, pause: false, bag: false, debug: false, ...c });
  const stepOnce = (intent: Intent): GameEvent[] => play().step(controls({ intent }));
  const hook = {
    /** The live World (plain data: JSON.stringify it to copy it out). */
    get world(): World { return play().world; },
    /** Stop (true) or resume (false) the game's own clock. */
    manual(on = true): void { dev.manual = on; },
    /** Start a fresh game with a seed, with the clock stopped. */
    reset(seed = 1): string {
      dev.manual = true;
      clearAudioLog();
      setScene(new PlayScene(newWorld(seed)));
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
      return runOps(parseScript(script), () => play().world, stepOnce).map(formatEvent);
    },
    /** One step with the pause key pressed (opens the pause menu, or closes the top overlay). */
    pause(): void { dev.manual = true; play().step(controls({ ui: { ...NO_UI, cancel: true }, pause: true })); },
    /** One step with the bag key pressed (opens the bag screen, or closes it). */
    bag(): void { dev.manual = true; play().step(controls({ bag: true })); },
    /** One step with the request log key pressed (opens the log, or closes it). */
    requests(): void { dev.manual = true; play().step(controls({ requests: true })); },
    /** One step of menu input for the top overlay: runestead.ui({ confirm: true }) or ({ tap: { x, y } }). */
    ui(input: Partial<UiInput>): void { dev.manual = true; play().step(controls({ ui: { ...NO_UI, ...input } })); },
    /** One step with the grimoire key pressed (opens the grimoire, or shuts it). */
    grimoire(): void { dev.manual = true; play().step(controls({ grimoire: true })); },
    /** The lines of text at the top of the screen (a fizzle, a new spell). */
    toasts: (): string[] => play().toasts.map(n => n.text),
    /** Show or hide the dev overlay (the ` key). */
    debug(): void { play().step(controls({ debug: true })); },
    describe: (): string => describe(play().world),
    map: (): string => asciiMap(play().world),
    /** How many overlays are open. */
    overlays: (): number => play().overlays.count,
    /** How many pickup notes are showing. */
    notes: (): number => play().notes.length,
    /** How many effects are playing. */
    fx: (): number => play().fx.length,
    /** Where sound stands: whether audio is running, the music, and the last sounds asked for (engine/audio.ts). */
    audio: audioState,
    /** One step with the mute key pressed. */
    mute(): void { play().step({ intent: { ...IDLE }, ui: NO_UI, pause: false, bag: false, debug: false, mute: true }); },
  };
  (window as unknown as { runestead: typeof hook }).runestead = hook;
}
