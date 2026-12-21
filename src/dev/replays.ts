// The dev build's flight recorder: every game being played keeps its last few minutes (recording.ts, Flight), which
// the Cheats menu (devMenus.ts) and the dev hook can watch again or copy out as a code for someone else to watch.
// It hears each step through scenes/devSeam.ts. Dev build only, and only in a browser.
import type { World } from '../game/world';
import { STEP_HZ } from '../game/clock';
import { devSeam } from '../scenes/devSeam';
import type { PlayScene } from '../scenes/play';
import { getScene, setScene } from '../scenes/scene';
import { BUILD } from './build';
import { Film, Flight, markOf, replay, tapeCode, tapeFromCode, type Recording } from './recording';
import { ReplayScene } from './replayScene';

/** One flight a scene. A scene that is gone takes its flight with it. */
const flights = new WeakMap<PlayScene, Flight>();

export function installReplays(): void {
  devSeam.beforeStep = (scene, intent) => {
    // a film being watched is not a game being played
    if (getScene() instanceof ReplayScene) return;
    let flight = flights.get(scene);
    if (!flight) flights.set(scene, flight = new Flight());
    flight.step(scene.world, intent);
  };
}

/** The scene's World was changed by something other than a step (a cheat, a dev script): its flight starts again from here. */
export const changedByHand = (scene: PlayScene): void => { flights.get(scene)?.cut(); };

/** How far back this scene's flight goes, in seconds. */
export const secondsKept = (scene: PlayScene): number => { const f = flights.get(scene)?.taken(); return f ? Math.floor(new Film(f.recording).length / STEP_HZ) : 0; };

/** A film of the last minutes opens this many steps before its end, playing: what was just seen comes first. */
const LEAD_IN = 15 * STEP_HZ;

/** Watch the last minutes of this scene's game. False if there are none yet. */
export function watchLast(scene: PlayScene): boolean {
  const flight = flights.get(scene)?.taken();
  if (!flight) return false;
  const film = new Film(flight.recording, flight.marks);
  scene.overlays.clear();
  setScene(new ReplayScene(film, scene, true, film.length - LEAD_IN));
  return true;
}

export interface Copied { code: string; /** It ends in the World the game is in: nothing changed the game but its steps. */ exact: boolean }
/** The last minutes of this scene's game as a code. Null if there are none yet. */
export async function copyLast(scene: PlayScene): Promise<Copied | null> {
  const flight = flights.get(scene)?.taken();
  if (!flight) return null;
  const end = markOf(scene.world), exact = endOf(flight.recording) === end;
  return { code: await tapeCode({ build: BUILD, recording: flight.recording, end }), exact };
}
const endOf = (recording: Recording): string => { const world: World = replay(recording); return markOf(world); };

/** Watch a code from its start. `scene` is what closing it goes back to. False for text that is not a recording this build can read. */
export async function watchCode(code: string, scene: PlayScene): Promise<boolean> {
  const tape = await tapeFromCode(code);
  if (!tape) return false;
  scene.overlays.clear();
  setScene(new ReplayScene(new Film(tape.recording), scene, false));
  return true;
}
