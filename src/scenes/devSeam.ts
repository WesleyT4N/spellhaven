// Where the dev build's playtest menus plug into the game's own screens. The dev tools (src/dev/devMenus.ts)
// fill this in at boot, behind the DEV_TOOLS flag; the player build leaves it empty, so its title screen and
// pause menu show no extra button and none of the dev code is packed into it.
import type { Ctx } from '../engine/gfx';
import type { Intent } from '../game/intent';
import type { World } from '../game/world';
import type { Overlay } from './overlays/overlay';
import type { PlayScene } from './play';

export const devSeam: {
  /** The title screen's "Jump to" menu. `go` starts play in the World of the point that was chosen. */
  jump?: (go: (world: World) => void) => Overlay;
  /** The buttons the dev build adds to the pause menu, for the game being played: start its moment again, jump to another, cheat. */
  pause?: (scene: PlayScene) => ReadonlyArray<{ label: string; run: () => void }>;
  /** The Cheats menu's auto dash: he dodges whenever he can, with no button pressed (to tell a slow dash from slow taps on a phone). */
  autoDash?: boolean;
  /** Told each step's intent just before a scene's World takes it: the dev build keeps the last minutes of the game (dev/replays.ts). */
  beforeStep?: (scene: PlayScene, intent: Intent) => void;
  /** The dev overlay's text (the ` key): where the game is and what just happened (dev/debugText.ts). */
  debugText?: (c: Ctx, scene: PlayScene) => void;
} = {};
