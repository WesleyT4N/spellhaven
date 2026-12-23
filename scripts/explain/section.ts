// What a section of the explainer videos is made of. A section is one video: a few scenes, each one line of
// narration with real game footage under it. The scenes run inside the game's own page (page.ts).
import type { Shot } from './shot';

/** One spoken word and when it is said, in seconds into its line. */
export interface Word { text: string; start: number; end: number }
/** A recorded line of narration: what was said, how long the recording is, and when each word falls. */
export interface VoiceLine { text: string; secs: number; words: Word[] }

/** A picture of something that is not the game itself, taken by the film script (screens.ts) before the scene begins. */
export type Screen =
  /** The asset lab, open on an entry, so many steps in, or so many further on than the picture before it if that was of the same entry. */
  | { page: 'lab'; tab: string; entry?: string; steps?: number; view?: Readonly<Record<string, string | number | boolean>> }
  /** The script editor, at an entry of the script, with this typed into its first line. */
  | { page: 'editor'; entry: string; typed?: string }
  /** A picture file, a star standing for whatever the build put in its name. */
  | { page: 'file'; path: string };

export interface Scene {
  /** What the narrator says. The recording's text must be the same, or the film script refuses to film. */
  say: string;
  /** Words the captions write another way than they are said: ["step World", "stepWorld"]. */
  written?: ReadonlyArray<readonly [said: string, written: string]>;
  /** The game this scene opens on: dev script (src/dev/script.ts), run on a plain world with seed 1. */
  setup: string;
  /** Pictures of other pages the scene shows, by name (Shot.screen). */
  screens?: Readonly<Record<string, Screen>>;
  /** Seconds of picture held after the line is over. Default 0.45. */
  tail?: number;
  /** Done once after the setup, before the first frame. */
  prepare?(s: Shot): Promise<void>;
  /** Move the game on for one frame of film. */
  play(s: Shot): void;
  /** Draw the frame: the game's picture, and what is drawn over it. */
  draw(s: Shot): void;
}

export interface Section {
  /** Its name in the film script and in the page's links. */
  id: string;
  title: string;
  /** The tab of the shareable architecture doc it belongs to. */
  tab: string;
  /** The pages of docs/architecture/ it explains: when one changes, the film script says the video may be out of date. */
  pages: string[];
  scenes: Scene[];
}
